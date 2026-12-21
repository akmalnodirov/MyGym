using MyGym.SharedKernel;

namespace MyGym.Modules.Identity.Domain.Avatars;

/// <summary>
/// An uploaded profile photo, checked from its bytes rather than from what the client claims, and
/// with its metadata removed.
/// </summary>
/// <remarks>
/// The reader walks the JPEG's marker segments without decoding the image. It accepts a baseline or
/// progressive 8-bit frame with one or three components at exactly <see cref="SidePx"/> square, and
/// drops every APP1–APP15 and comment segment, before or between scans, so EXIF (a phone's GPS position, for one) never
/// reaches storage. Canvas output, which is what the Mini App sends, carries none of those anyway;
/// this covers a request made by hand. Nothing may follow the end marker.
/// </remarks>
public sealed class JpegAvatarImage
{
    public const int MaxBytes = 102_400;
    public const int SidePx = 256;

    /// <summary>
    /// The most scans a photo may have. A canvas encoder writes one (baseline) or about ten
    /// (progressive); every scan is work for each decoder that shows the photo, and thousands of tiny
    /// ones fit in <see cref="MaxBytes"/>.
    /// </summary>
    public const int MaxScans = 32;
    public const string ContentType = "image/jpeg";

    private const byte MarkerPrefix = 0xFF;
    private const byte StartOfImage = 0xD8;
    private const byte EndOfImage = 0xD9;
    private const byte StartOfScan = 0xDA;
    private const byte BaselineFrame = 0xC0;
    private const byte ProgressiveFrame = 0xC2;
    private const byte FirstApplicationSegment = 0xE1;
    private const byte LastApplicationSegment = 0xEF;
    private const byte CommentSegment = 0xFE;
    private const byte HuffmanTables = 0xC4;
    private const byte QuantisationTables = 0xDB;
    private const byte RestartInterval = 0xDD;
    private const int SupportedPrecisionBits = 8;

    private JpegAvatarImage(byte[] content, int widthPx, int heightPx)
    {
        Content = content;
        WidthPx = widthPx;
        HeightPx = heightPx;
    }

    /// <summary>The JPEG as stored: the input minus its metadata segments.</summary>
    public byte[] Content { get; }
    public int WidthPx { get; }
    public int HeightPx { get; }

    public static Result<JpegAvatarImage> Read(ReadOnlySpan<byte> bytes)
    {
        if (bytes.Length > MaxBytes)
            return Fail(IdentityErrors.AvatarTooLarge, $"An avatar may be at most {MaxBytes} bytes.");

        if (bytes.Length < 4 || bytes[0] != MarkerPrefix || bytes[1] != StartOfImage)
            return Unsupported();

        var output = new List<byte>(bytes.Length) { MarkerPrefix, StartOfImage };
        var position = 2;
        (int Width, int Height)? frame = null;
        var inScans = false;
        var scans = 0;

        while (true)
        {
            if (position >= bytes.Length || bytes[position] != MarkerPrefix)
                return Unsupported();

            // Any number of 0xFF fill bytes may precede a marker.
            while (position < bytes.Length && bytes[position] == MarkerPrefix)
                position++;

            if (position >= bytes.Length)
                return Unsupported();

            var marker = bytes[position];
            var segmentStart = position - 1;
            position++;

            // The end marker must close a file that has a frame and a scan, and nothing may follow
            // it: bytes after it are invisible to an image viewer but not to everything else.
            if (marker == EndOfImage)
            {
                if (!inScans || position != bytes.Length)
                    return Unsupported();

                output.AddRange([MarkerPrefix, EndOfImage]);
                break;
            }

            if (IsStandalone(marker) || (inScans && !IsAllowedBetweenScans(marker)))
                return Unsupported();

            if (position + 2 > bytes.Length)
                return Unsupported();

            var length = (bytes[position] << 8) | bytes[position + 1];
            if (length < 2 || position + length > bytes.Length)
                return Unsupported();

            var payload = bytes.Slice(position + 2, length - 2);
            var segmentEnd = position + length;

            if (marker is BaselineFrame or ProgressiveFrame)
            {
                // One frame, one size: a second header would let a decoder size the image from it.
                if (frame is not null)
                    return Unsupported();

                frame = ReadFrame(payload);
                if (frame is null)
                    return Unsupported();
            }
            else if (IsOtherFrame(marker))
            {
                return Unsupported();
            }

            if (!IsMetadata(marker))
                output.AddRange(bytes[segmentStart..segmentEnd]);

            position = segmentEnd;

            if (marker == StartOfScan)
            {
                if (frame is null)
                    return Unsupported();

                scans++;
                if (scans > MaxScans)
                    return Unsupported();

                inScans = true;
                var scanEnd = FindEndOfEntropyData(bytes, position);
                output.AddRange(bytes[position..scanEnd]);
                position = scanEnd;
            }
        }

        var (width, height) = frame!.Value;
        if (width != SidePx || height != SidePx)
            return Fail(
                IdentityErrors.AvatarDimensionsInvalid,
                $"An avatar must be exactly {SidePx} × {SidePx} pixels.");

        return Result<JpegAvatarImage>.Success(new JpegAvatarImage([.. output], width, height));
    }

    /// <summary>
    /// Where a scan's compressed data ends: at the first 0xFF that starts a real marker. Inside the
    /// data, 0xFF 0x00 is an escaped byte and 0xFF 0xD0–0xD7 a restart marker; both belong to it.
    /// </summary>
    private static int FindEndOfEntropyData(ReadOnlySpan<byte> bytes, int start)
    {
        var position = start;
        while (position < bytes.Length - 1)
        {
            if (bytes[position] == MarkerPrefix)
            {
                var next = bytes[position + 1];
                if (next != 0x00 && next is not (>= 0xD0 and <= 0xD7))
                    return position;

                position += 2;
                continue;
            }

            position++;
        }

        return bytes.Length;
    }

    // After the first scan a progressive file has more tables and scans, nothing else. Metadata
    // there is dropped like anywhere else; a second frame header or an unknown marker is refused,
    // and so is DNL, which would redefine the height checked above (a canvas never writes one).
    private static bool IsAllowedBetweenScans(byte marker) =>
        marker is StartOfScan or HuffmanTables or QuantisationTables or RestartInterval
            || IsMetadata(marker);

    private static (int Width, int Height)? ReadFrame(ReadOnlySpan<byte> payload)
    {
        if (payload.Length < 6 || payload[0] != SupportedPrecisionBits)
            return null;

        var components = payload[5];
        if (components is not (1 or 3))
            return null;

        var height = (payload[1] << 8) | payload[2];
        var width = (payload[3] << 8) | payload[4];
        return (width, height);
    }

    // Markers that carry no length, other than the end marker: TEM, RST0–RST7 and SOI. None
    // belongs outside a scan's data.
    private static bool IsStandalone(byte marker) =>
        marker is 0x01 or (>= 0xD0 and <= 0xD7) or StartOfImage;

    // Every start-of-frame variant this reader does not accept: extended, lossless, hierarchical
    // and arithmetic-coded frames.
    private static bool IsOtherFrame(byte marker) =>
        marker is 0xC1 or 0xC3 or (>= 0xC5 and <= 0xC7) or (>= 0xC9 and <= 0xCB) or (>= 0xCD and <= 0xCF);

    private static bool IsMetadata(byte marker) =>
        marker is (>= FirstApplicationSegment and <= LastApplicationSegment) or CommentSegment;

    private static Result<JpegAvatarImage> Unsupported() =>
        Fail(IdentityErrors.AvatarTypeUnsupported, "An avatar must be a baseline or progressive JPEG.");

    private static Result<JpegAvatarImage> Fail(string code, string message) =>
        Result<JpegAvatarImage>.Failure(new Error(code, message));
}

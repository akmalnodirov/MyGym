using MyGym.SharedKernel;

namespace MyGym.Modules.Identity.Domain.Avatars;

/// <summary>
/// An uploaded profile photo, checked from its bytes rather than from what the client claims, and
/// with its metadata removed.
/// </summary>
/// <remarks>
/// The reader walks the JPEG's marker segments without decoding the image. It accepts a baseline or
/// progressive 8-bit frame with one or three components at exactly <see cref="SidePx"/> square, and
/// drops every APP1–APP15 and comment segment, so EXIF (a phone's GPS position, for one) never
/// reaches storage. Canvas output, which is what the Mini App sends, carries none of those anyway;
/// this covers a request made by hand.
/// </remarks>
public sealed class JpegAvatarImage
{
    public const int MaxBytes = 102_400;
    public const int SidePx = 256;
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

            if (IsStandalone(marker))
                return Unsupported();

            if (position + 2 > bytes.Length)
                return Unsupported();

            var length = (bytes[position] << 8) | bytes[position + 1];
            if (length < 2 || position + length > bytes.Length)
                return Unsupported();

            var payload = bytes.Slice(position + 2, length - 2);
            var segmentEnd = position + length;

            if (marker == StartOfScan)
            {
                if (frame is null || bytes[^2] != MarkerPrefix || bytes[^1] != EndOfImage)
                    return Unsupported();

                output.AddRange(bytes[segmentStart..]);
                break;
            }

            if (marker is BaselineFrame or ProgressiveFrame)
            {
                var read = ReadFrame(payload);
                if (read is null)
                    return Unsupported();

                frame = read;
            }
            else if (IsOtherFrame(marker))
            {
                return Unsupported();
            }

            if (!IsMetadata(marker))
                output.AddRange(bytes[segmentStart..segmentEnd]);

            position = segmentEnd;
        }

        var (width, height) = frame.Value;
        if (width != SidePx || height != SidePx)
            return Fail(
                IdentityErrors.AvatarDimensionsInvalid,
                $"An avatar must be exactly {SidePx} × {SidePx} pixels.");

        return Result<JpegAvatarImage>.Success(new JpegAvatarImage([.. output], width, height));
    }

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

    // Markers that carry no length: TEM, RST0–RST7, SOI and EOI. None belongs before the scan.
    private static bool IsStandalone(byte marker) =>
        marker is 0x01 or (>= 0xD0 and <= 0xD7) or StartOfImage or EndOfImage;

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

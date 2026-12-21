using System.Text;

namespace MyGym.Modules.Identity.Domain.Tests;

/// <summary>
/// Assembles synthetic JPEG files segment by segment. The avatar reader never decodes the scan, so
/// a file with the right markers is a JPEG as far as it is concerned, and each test can build
/// exactly the shape it needs. Linked into the integration tests as well.
/// </summary>
public static class TestJpeg
{
    /// <summary>Bytes that stand in for compressed image data; a stripped file must keep them.</summary>
    public static readonly byte[] ScanData = [0x12, 0x34, 0x56, 0x78, 0x9A, 0xBC];

    public static byte[] Build(
        int width = 256,
        int height = 256,
        int components = 3,
        byte sofMarker = 0xC0,
        IEnumerable<byte[]>? extraSegments = null,
        bool trailingEoi = true,
        IEnumerable<byte[]>? afterFirstScan = null,
        byte[]? afterEnd = null)
    {
        var bytes = new List<byte> { 0xFF, 0xD8 };
        bytes.AddRange(Segment(0xE0, [.. Encoding.ASCII.GetBytes("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]));

        foreach (var segment in extraSegments ?? [])
            bytes.AddRange(segment);

        bytes.AddRange(Segment(0xDB, [0, .. Enumerable.Repeat((byte)1, 64)]));

        var frame = new List<byte> { 8, (byte)(height >> 8), (byte)height, (byte)(width >> 8), (byte)width, (byte)components };
        for (var i = 1; i <= components; i++)
            frame.AddRange([(byte)i, 0x11, 0]);

        bytes.AddRange(Segment(sofMarker, [.. frame]));
        bytes.AddRange(Segment(0xC4, [0, .. Enumerable.Repeat((byte)0, 16)]));
        bytes.AddRange(Segment(0xDA, [1, 1, 0, 0, 63, 0]));
        bytes.AddRange(ScanData);

        foreach (var chunk in afterFirstScan ?? [])
            bytes.AddRange(chunk);

        if (trailingEoi)
            bytes.AddRange([0xFF, 0xD9]);

        bytes.AddRange(afterEnd ?? []);

        return [.. bytes];
    }

    public static byte[] Segment(byte marker, byte[] payload)
    {
        var length = payload.Length + 2;
        return [0xFF, marker, (byte)(length >> 8), (byte)length, .. payload];
    }

    public static byte[] Exif(string secret) =>
        Segment(0xE1, [.. Encoding.ASCII.GetBytes("Exif\0\0"), .. Encoding.ASCII.GetBytes(secret)]);

    /// <summary>A second scan, as a progressive file has: its header, then entropy-coded bytes.</summary>
    public static byte[] SecondScan() => [.. Segment(0xDA, [1, 1, 0, 0, 63, 0]), .. ScanData];

    public static byte[] Comment(string text) => Segment(0xFE, Encoding.ASCII.GetBytes(text));

    public static bool Contains(byte[] haystack, string text) =>
        haystack.AsSpan().IndexOf(Encoding.ASCII.GetBytes(text)) >= 0;
}

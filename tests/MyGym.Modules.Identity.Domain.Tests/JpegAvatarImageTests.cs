using MyGym.Modules.Identity.Domain;
using MyGym.Modules.Identity.Domain.Avatars;
using Shouldly;

namespace MyGym.Modules.Identity.Domain.Tests;

public class JpegAvatarImageTests
{
    [Fact]
    public void Reads_a_256_baseline_jpeg()
    {
        var result = JpegAvatarImage.Read(TestJpeg.Build());

        result.IsSuccess.ShouldBeTrue();
        result.Value.WidthPx.ShouldBe(256);
        result.Value.HeightPx.ShouldBe(256);
    }

    [Fact]
    public void Reads_a_progressive_and_a_greyscale_jpeg()
    {
        JpegAvatarImage.Read(TestJpeg.Build(sofMarker: 0xC2)).IsSuccess.ShouldBeTrue();
        JpegAvatarImage.Read(TestJpeg.Build(components: 1)).IsSuccess.ShouldBeTrue();
    }

    [Fact]
    public void Strips_exif_and_comments_but_keeps_jfif()
    {
        var input = TestJpeg.Build(extraSegments: [TestJpeg.Exif("GPS-SECRET"), TestJpeg.Comment("hello")]);

        var content = JpegAvatarImage.Read(input).Value.Content;

        TestJpeg.Contains(content, "GPS-SECRET").ShouldBeFalse();
        TestJpeg.Contains(content, "hello").ShouldBeFalse();
        content[..4].ShouldBe(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 });
        content[^2..].ShouldBe(new byte[] { 0xFF, 0xD9 });
        content.AsSpan().IndexOf(TestJpeg.ScanData).ShouldBeGreaterThan(0);
        content.Length.ShouldBe(TestJpeg.Build().Length);
    }

    // Each scan is work for every decoder that shows the photo; a canvas encoder writes at most ten
    // or so. Thousands of tiny scans fit in 100 KB.
    [Theory]
    [InlineData(JpegAvatarImage.MaxScans, true)]
    [InlineData(JpegAvatarImage.MaxScans + 1, false)]
    public void Limits_how_many_scans_a_photo_may_have(int scans, bool accepted)
    {
        var input = TestJpeg.Build(
            sofMarker: 0xC2,
            afterFirstScan: Enumerable.Range(0, scans - 1).Select(_ => TestJpeg.SecondScan()));

        var result = JpegAvatarImage.Read(input);

        result.IsSuccess.ShouldBe(accepted);
        if (!accepted)
            result.Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
    }

    [Fact]
    public void Strips_metadata_between_scans_and_keeps_the_scans()
    {
        var input = TestJpeg.Build(
            sofMarker: 0xC2,
            afterFirstScan: [TestJpeg.Comment("hidden"), TestJpeg.Exif("GPS-SECRET"), TestJpeg.SecondScan()]);

        var content = JpegAvatarImage.Read(input).Value.Content;

        TestJpeg.Contains(content, "hidden").ShouldBeFalse();
        TestJpeg.Contains(content, "GPS-SECRET").ShouldBeFalse();
        content.Length.ShouldBe(TestJpeg.Build(sofMarker: 0xC2, afterFirstScan: [TestJpeg.SecondScan()]).Length);
    }

    [Fact]
    public void Keeps_stuffed_bytes_and_restart_markers_inside_a_scan()
    {
        byte[] entropy = [0x01, 0xFF, 0x00, 0x02, 0xFF, 0xD0, 0x03];
        var input = TestJpeg.Build(afterFirstScan: [entropy]);

        var content = JpegAvatarImage.Read(input).Value.Content;

        content.Length.ShouldBe(input.Length);
    }

    [Fact]
    public void Rejects_bytes_after_the_end_marker()
    {
        var input = TestJpeg.Build(afterEnd: [.. "<script>"u8, 0xFF, 0xD9]);

        JpegAvatarImage.Read(input).Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
    }

    [Fact]
    public void Rejects_a_frame_header_after_the_scan()
    {
        var input = TestJpeg.Build(afterFirstScan: [TestJpeg.Segment(0xC0, [8, 1, 0, 1, 0, 1, 1, 0x11, 0])]);

        JpegAvatarImage.Read(input).Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
    }

    // A decoder that trusts the first frame header would size the image from it, not from the
    // 256 × 256 one checked here.
    [Fact]
    public void Rejects_a_second_frame_header_before_the_scan()
    {
        var huge = TestJpeg.Segment(0xC0, [8, 0xFF, 0xFF, 0xFF, 0xFF, 1, 1, 0x11, 0]);
        var input = TestJpeg.Build(extraSegments: [huge]);

        JpegAvatarImage.Read(input).Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
    }

    // DNL redefines the image height after the first scan; a canvas encoder never writes one.
    [Fact]
    public void Rejects_a_number_of_lines_segment_after_the_scan()
    {
        var input = TestJpeg.Build(afterFirstScan: [TestJpeg.Segment(0xDC, [0xFF, 0xFF])]);

        JpegAvatarImage.Read(input).Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
    }

    [Theory]
    [InlineData(255, 256)]
    [InlineData(512, 512)]
    public void Rejects_wrong_dimensions(int width, int height)
    {
        var result = JpegAvatarImage.Read(TestJpeg.Build(width, height));

        result.Error.Code.ShouldBe(IdentityErrors.AvatarDimensionsInvalid);
    }

    [Fact]
    public void Rejects_more_than_100_KB()
    {
        var valid = TestJpeg.Build();
        var padded = new byte[JpegAvatarImage.MaxBytes + 1];
        valid.CopyTo(padded, 0);

        JpegAvatarImage.Read(padded).Error.Code.ShouldBe(IdentityErrors.AvatarTooLarge);
    }

    [Fact]
    public void Rejects_non_jpeg_bytes()
    {
        byte[] png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0];

        JpegAvatarImage.Read(png).Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
        JpegAvatarImage.Read([]).Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
        JpegAvatarImage.Read([0xFF, 0xD8]).Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
    }

    [Theory]
    [InlineData(0xC1, 3)]
    [InlineData(0xC3, 3)]
    [InlineData(0xC0, 4)]
    public void Rejects_unsupported_frames(int sofMarker, int components)
    {
        var result = JpegAvatarImage.Read(TestJpeg.Build(sofMarker: (byte)sofMarker, components: components));

        result.Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
    }

    [Fact]
    public void Rejects_a_missing_end_marker()
    {
        JpegAvatarImage.Read(TestJpeg.Build(trailingEoi: false)).Error.Code
            .ShouldBe(IdentityErrors.AvatarTypeUnsupported);
    }

    [Fact]
    public void Never_throws_on_truncated_input()
    {
        var valid = TestJpeg.Build(extraSegments: [TestJpeg.Exif("x")]);

        for (var length = 0; length < valid.Length; length++)
        {
            var result = Should.NotThrow(() => JpegAvatarImage.Read(valid.AsSpan(0, length)));
            result.IsFailure.ShouldBeTrue($"a {length}-byte prefix was accepted");
        }
    }

    [Fact]
    public void A_segment_length_past_the_end_is_rejected()
    {
        byte[] lying = [0xFF, 0xD8, 0xFF, 0xE0, 0x7F, 0xFF, 0, 0, 0xFF, 0xD9];

        JpegAvatarImage.Read(lying).Error.Code.ShouldBe(IdentityErrors.AvatarTypeUnsupported);
    }
}

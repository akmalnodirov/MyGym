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

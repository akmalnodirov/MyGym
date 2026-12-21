using MyGym.SharedKernel;

namespace MyGym.Modules.Identity.Domain.Avatars;

/// <summary>What a profile shows about an uploaded photo, read without its bytes.</summary>
public sealed record AvatarMetadata(AvatarId Id, string ContentType, int SizeBytes);

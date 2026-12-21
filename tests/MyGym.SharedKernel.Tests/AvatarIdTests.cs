using MyGym.SharedKernel;
using Shouldly;

namespace MyGym.SharedKernel.Tests;

public class AvatarIdTests
{
    // The id is the photo's public address. A version 7 id would carry the upload time, to the
    // millisecond, to anyone the address reaches; the spec asks for a random one.
    [Fact]
    public void A_new_avatar_id_is_random_and_carries_no_time()
    {
        AvatarId.New().Value.Version.ShouldBe(4);
    }
}

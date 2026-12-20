using MyGym.Modules.Identity.Domain;
using Shouldly;

namespace MyGym.Modules.Identity.Domain.Tests;

public class AppLanguageTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 20, 12, 0, 0, TimeSpan.Zero);

    private static AppUser NewUser() => AppUser.Register(42L, "Akmal", null, "ru", Now).Value;

    [Fact]
    public void A_new_user_speaks_Uzbek()
    {
        // Uzbek is the owner's chosen default for everyone, whatever Telegram reports.
        NewUser().AppLanguage.ShouldBe(AppLanguage.Uzbek);
    }

    [Fact]
    public void Changing_the_language_stores_it()
    {
        var user = NewUser();

        var result = user.ChangeAppLanguage(AppLanguage.Russian);

        result.IsSuccess.ShouldBeTrue();
        user.AppLanguage.ShouldBe(AppLanguage.Russian);
    }

    [Fact]
    public void An_undefined_language_is_rejected()
    {
        var user = NewUser();

        var result = user.ChangeAppLanguage((AppLanguage)99);

        result.IsFailure.ShouldBeTrue();
        result.Error.Code.ShouldBe("profile.app_language_invalid");
        user.AppLanguage.ShouldBe(AppLanguage.Uzbek);
    }
}

namespace MyGym.Modules.Identity.Domain;

/// <summary>
/// The language the user chose for the app. It is not Telegram's <c>language_code</c>: that is what
/// Telegram reports, and the owner chose Uzbek as everyone's default regardless of it.
/// </summary>
public enum AppLanguage
{
    Uzbek = 1,
    Russian = 2,
    English = 3
}

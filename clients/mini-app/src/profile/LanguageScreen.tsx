import { useT } from "../i18n/I18nProvider";
import { LANGUAGE_NAMES, LOCALES, type Locale } from "../i18n/languages";
import { useChooseLanguage } from "../i18n/useLanguageSync";
import { Icon } from "../ui/Icon";
import { ListGroup } from "../ui/ListGroup";
import { ListRow } from "../ui/ListRow";

/**
 * The three languages, each named in itself so anyone can find their own. A tap switches the app
 * at once, saves in the background and goes back; a failed save is reported on Profile.
 */
export function LanguageScreen({ onChosen }: { onChosen: () => void }) {
  const { t, locale } = useT();
  const { choose } = useChooseLanguage();

  const onPick = (next: Locale): void => {
    if (next !== locale) choose(next);
    onChosen();
  };

  return (
    <div className="screen">
      <header>
        <h1 className="title">{t.profile.language}</h1>
      </header>
      <ListGroup>
        {LOCALES.map((option) => (
          <ListRow
            key={option}
            primary={<span lang={option}>{LANGUAGE_NAMES[option]}</span>}
            trailing={option === locale ? <Icon name="check" size={20} /> : undefined}
            isCurrent={option === locale}
            onClick={() => onPick(option)}
          />
        ))}
      </ListGroup>
    </div>
  );
}

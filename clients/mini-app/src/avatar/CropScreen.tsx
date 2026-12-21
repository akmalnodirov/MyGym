import { useT } from "../i18n/I18nProvider";

export function CropScreen() {
  const { t } = useT();
  return (
    <div className="screen">
      <h1 className="large-title">{t.avatar.cropTitle}</h1>
    </div>
  );
}

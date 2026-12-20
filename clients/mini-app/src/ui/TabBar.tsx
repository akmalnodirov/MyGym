import { Icon, type IconName } from "./Icon";

interface Tab {
  path: string;
  label: string;
  icon: IconName;
}

export function TabBar({
  tabs,
  activePath,
  onSelect,
  navigationLabel,
}: {
  tabs: Tab[];
  navigationLabel: string;
  activePath: string;
  onSelect: (path: string) => void;
}) {
  return (
    <nav className="tab-bar" aria-label={navigationLabel}>
      {tabs.map((tab) => {
        const isActive = tab.path === activePath;
        return (
          <button
            key={tab.path}
            type="button"
            className={`tab-bar__tab${isActive ? " tab-bar__tab--active" : ""}`}
            aria-current={isActive ? "page" : undefined}
            onClick={() => onSelect(tab.path)}
          >
            <Icon name={tab.icon} size={26} />
            <span className="tab-bar__label">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

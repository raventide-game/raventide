import { Icon, type IconName } from "./icons";

export type CostResource = "timber" | "iron" | "stone" | "silver" | "food" | "karls";
export type CostAmounts = Partial<Record<CostResource, number>>;

const RESOURCES: readonly { key: CostResource; label: string; icon: IconName }[] = [
  { key: "timber", label: "timber", icon: "timber" },
  { key: "iron", label: "iron", icon: "iron" },
  { key: "stone", label: "stone", icon: "stone" },
  { key: "silver", label: "Silver", icon: "silver" },
  { key: "food", label: "food", icon: "food" },
  { key: "karls", label: "karls", icon: "army" }
];

/** `have` omits a resource when it must not be checked. */
export function CostList({ cost, have }: { readonly cost: CostAmounts; readonly have?: CostAmounts | undefined }) {
  return (
    <span className="cost-icons">
      {RESOURCES.filter(({ key }) => (cost[key] ?? 0) > 0).map(({ key, label, icon }) => {
        const need = cost[key]!;
        const held = have?.[key];
        const short = held !== undefined && held < need;
        const shortText = `not enough: need ${need}, have ${held}`;
        return (
          <span
            key={key}
            className={short ? "cost-icon is-short" : "cost-icon"}
            data-resource={key}
            title={short ? `${label}: ${shortText}` : label}
          >
            <Icon name={icon} />
            {need}
            <span className="visually-hidden">
              {" "}
              {label}
              {short ? `, ${shortText}` : ""}
            </span>
          </span>
        );
      })}
    </span>
  );
}

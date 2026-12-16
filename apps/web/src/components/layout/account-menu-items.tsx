import { Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { DropdownMenuGroup, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Can } from "@/components/auth/can";
import { useMe } from "@/features/me/use.me";
import { isHttpUrl } from "@/lib/safe-url";
import { ACCOUNT_MENU_ITEMS } from "./account-menu.config";

type AccountMenuItemsProps = {
  /** Called after a link is followed, so the mobile drawer can close itself. */
  onNavigate?: () => void;
};

/**
 * Own-account links of the profile menu (DS-L06: account pages live here, not in the
 * sidebar groups). Shared by the sidebar footer and the topbar avatar menu.
 */
export function AccountMenuItems({ onNavigate }: AccountMenuItemsProps) {
  const { data: me } = useMe();
  const erpUrl = me && isHttpUrl(me.erp_web_url) ? me.erp_web_url : undefined;

  return (
    <DropdownMenuGroup>
      {ACCOUNT_MENU_ITEMS.map(item => {
        const Icon = item.icon;
        return (
          <Can key={item.url} anyOf={item.perm ? Array.isArray(item.perm) ? item.perm : [item.perm] : undefined}
            allOf={item.allOf ? [...item.allOf] : undefined}>
            <DropdownMenuItem asChild>
              <Link to={item.url} onClick={onNavigate}>
                {Icon && <Icon />}
                <span>{item.title}</span>
              </Link>
            </DropdownMenuItem>
          </Can>
        );
      })}
      {erpUrl && (
        <DropdownMenuItem asChild>
          <a href={erpUrl}>
            <ExternalLink />
            <span>Buka ERP</span>
          </a>
        </DropdownMenuItem>
      )}
    </DropdownMenuGroup>
  );
}

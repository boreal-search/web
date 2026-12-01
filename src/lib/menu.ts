// Keyboard movement inside a role="menu": shared by the trail menu and the sidebar's group menu.

const items = (menu: HTMLElement | undefined) => [
	...(menu?.querySelectorAll<HTMLElement>('[role^=menuitem]') ?? [])
];

/** Focus the menu's first item. */
export const focusFirst = (menu: HTMLElement | undefined) => items(menu)[0]?.focus();

/** Arrow keys (wrapping), Home and End move between items. Returns whether it used the key. */
export function moveInMenu(menu: HTMLElement | undefined, key: string): boolean {
	const all = items(menu);
	const at = all.indexOf(document.activeElement as HTMLElement);
	const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[key];
	if (to === undefined) return false;
	all.at(to % all.length)?.focus();
	return true;
}

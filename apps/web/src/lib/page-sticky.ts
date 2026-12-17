/**
 * Sticky classes of a page header and a page action footer (DS-F06).
 *
 * The shell scrolls `<main class="flex-1 overflow-auto p-4 md:p-6">` (`app/(application)/route.tsx`). A sticky element sticks to the
 * content box of `<main>`, so the padding showed as a gap of 24 px (desktop) or 16 px (375 px) between the element and the topbar
 * or the screen bottom (QA r4). A negative offset equal to the padding makes the stuck element flush. `test/lib/page-sticky.test.ts`
 * reads the padding of the shell and fails when the two differ.
 *
 * The header is sticky from `md` up only: at 375 px it is about 216 px tall, a quarter of the screen. DESIGN.md → DS-F06 has no
 * rule for small screens, so a phone scrolls the header with the page. The footer is small and stays sticky at every size.
 * The padding and the negative margin of equal size keep the layout at rest unchanged.
 */
export const STICKY_PAGE_HEADER = "md:sticky md:-top-6 md:z-10 md:-mt-4 md:bg-background md:pt-4";
export const STICKY_PAGE_FOOTER = "sticky -bottom-4 z-10 -mb-3 pb-3 md:-bottom-6";

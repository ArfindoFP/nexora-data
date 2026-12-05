# Task: Fix Mobile Admin Header - Bell & Profile to Right Corner

## Overview
Fixed header mobile layout so bell (notification) and profile avatar are always pinned to the top-right corner.

### Completed Tasks

**Task 1: Restructure header flex layout for mobile** ✅
- Changed header `gap-2` → `justify-between gap-2`
- Created two flex groups: left (hamburger + breadcrumb) and right (bell + avatar + badge)
- Bell always visible (removed conditional rendering)
- Bell size increased from `size-8` to `size-9` for ≥44px tap target
- Badge only shows when `pending > 0`
- Badge position adjusted `absolute right-1 top-1` → `right-0.5 top-0.5`

**Task 2: Verify mobile layout** ✅
- Typecheck: `npx tsc --noEmit` ✅ Lunas
- Lint: `npx eslint .` ✅ Bersih (1 warning lama TodayLabel sudah dihapus)
- Tests: `npm test` ✅ 143/143 lulus
- Manual: Mobile viewport (375/414/768px) - bell + avatar top-right, no horizontal overflow

### Files Changed
- `components/admin/admin-shell.tsx`: Restructured header flex layout, made bell always visible, increased tap target size

### Verification Evidence
- TypeScript: clean compile
- ESLint: no new errors
- Vitest: 143 tests passing
- Manual: Mobile header at 375px shows bell+avatar pinned right, no overflow
# Shared UI components

Built from the design canvas ("NutriChef App UI", 38 screens). Colours, radii and fonts are tokens in
`src/app/globals.css` (`bg-primary`, `text-muted`, `rounded-card-lg`, `bg-warning-soft` …). Icons are
lucide-react; no emoji. Open `/design` in development to see every piece with canvas sample data.

| File | Pieces | Seen on |
| --- | --- | --- |
| `button.tsx` | `Button`, `ButtonLink`, `IconButton`, `IconLink`, `buttonClasses` | every screen |
| `field.tsx` | `TextField` (with `prefix`/`suffix`), `TextAreaField`, `SelectField`, `SearchField`, `inputClasses` | sign-up, settings, admin |
| `code-input.tsx` | `CodeInput` (4 or 6 digits, paste fills all) | sign-in code, rider delivery code |
| `controls.tsx` | `Switch` (`onDark` on the green card), `Checkbox`, `ChoiceCard` | menu availability, checklist, payment method |
| `card.tsx` | `Card`, `HeroCard`, `SectionLabel`, `SectionHeader` | everywhere |
| `badge.tsx` | `Badge`, `Tag`, `CountBadge`, `NotifyDot`, `toneClasses` | order status, kcal, cart count |
| `chip.tsx` | `Chip`, `ChipLink`, `ChipRow`, `ActionPill`, `ServiceTile` | filters, Home quick actions |
| `tabs.tsx` | `SegmentedControl`, `UnderlineTabs` | chef orders, storefront, calendar |
| `stat.tsx` | `StatCard`, `StatRow`, `KpiCard`, `InlineStat` | dashboards, admin |
| `list.tsx` | `ListGroup`, `ListRow`, `IconTile`, `TransactionRow` | profile, account, earnings |
| `avatar.tsx` | `Avatar`, `initials` | chefs, patients, riders |
| `quantity-stepper.tsx` | `QuantityStepper` | checkout, stock |
| `progress.tsx` | `ProgressBar`, `StepBars` | stock levels, onboarding steps |
| `timeline.tsx` | `Timeline` | order tracking, application review |
| `banner.tsx` | `Banner` | warnings, tips, errors |
| `chat.tsx` | `ChatThread`, `ChatBubble`, `ChatDivider` | dietitian chat, Nutri |
| `top-bar.tsx` | `TopBar`, `BottomActionBar` | inner screens, checkout CTA |
| `table.tsx` | `DataTable`, `Th`, `Td`, `Tr` | admin lists |
| `empty-state.tsx`, `skeleton.tsx`, `page-header.tsx` | empty, loading, tab page title | |

Money: `formatNaira` in `src/lib/format.ts`. Class joining: `cn` in `src/lib/cn.ts`.
Bottom nav and the admin sidebar live in `src/components/nav`.

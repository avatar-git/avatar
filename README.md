# Avatar SDK

Modern UI design system and component library for avatar rendering, grouping, and theming.

## Features

- **Avatar** - Renders user avatars with image, initials, or placeholder fallback
- **AvatarGroup** - Stacked avatar groups with overflow indicator
- **AvatarBadge** - Avatar with notification badge
- **Theming** - Dark/light themes with full customization
- **Animations** - Smooth Framer Motion transitions
- **TypeScript** - Full type safety

## Installation

```bash
npm install @prodya/avatar-sdk
```

## Quick Start

```tsx
import { Avatar, AvatarGroup, ThemeProvider } from '@prodya/avatar-sdk';

function App() {
  return (
    <ThemeProvider>
      <Avatar
        name="Mohammed"
        src="/avatar.jpg"
        size="lg"
        status="online"
      />

      <AvatarGroup
        avatars={[
          { name: "Alice", src: "/alice.jpg" },
          { name: "Bob", src: "/bob.jpg" },
          { name: "Charlie" },
        ]}
        max={3}
        size="md"
      />
    </ThemeProvider>
  );
}
```

## Theming

```tsx
import { ThemeProvider, createTheme } from '@prodya/avatar-sdk';

const myTheme = createTheme({
  colors: {
    primary: '#7c3aed',
    background: '#0a0a0a',
  },
});

<ThemeProvider theme={myTheme}>
  {/* Your app */}
</ThemeProvider>
```

## API

### Avatar Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `name` | `string` | - | User name (used for initials) |
| `src` | `string` | - | Image URL |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| '2xl'` | `'md'` | Avatar size |
| `shape` | `'circle' \| 'square' \| 'rounded'` | `'circle'` | Avatar shape |
| `status` | `'online' \| 'offline' \| 'busy' \| 'away' \| 'dnd'` | - | Status indicator |
| `onClick` | `() => void` | - | Click handler |

## License

MIT

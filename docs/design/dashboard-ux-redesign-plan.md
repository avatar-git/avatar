# Dashboard UX Redesign Plan

**Swarm**: Morphaze Creative Excellence
**Status**: Ready for Implementation
**Priority**: P1 — Developer and business surface

---

## 1. Dashboard Architecture

The dashboard serves developers and business users managing their Morphaze integration. It must feel enterprise-credible while maintaining the Morphaze visual identity.

### Layout Structure

```
┌──────────────────────────────────────────────────────────┐
│  Top Bar (breadcrumbs, search, user menu)                │
├────────────┬─────────────────────────────────────────────┤
│            │                                             │
│  Sidebar   │  Main Content Area                          │
│  (240px)   │                                             │
│            │  ┌─────────────────────────────────────┐    │
│  - Logo    │  │  Page Header                        │    │
│  - Org     │  ├─────────────────────────────────────┤    │
│  - Nav     │  │                                     │    │
│  - Plan    │  │  Page Content                       │    │
│            │  │                                     │    │
│            │  │                                     │    │
│            │  └─────────────────────────────────────┘    │
│            │                                             │
└────────────┴─────────────────────────────────────────────┘
```

### Page Routes

| Route | Page | Component |
|---|---|---|
| `/dashboard` | Projects | `DashboardProjects` |
| `/dashboard/project/:id` | Project Detail | `ProjectDetail` |
| `/dashboard/api-keys` | API Keys | `DashboardApiKeys` |
| `/dashboard/usage` | Usage & Analytics | `DashboardUsage` |
| `/dashboard/billing` | Billing & Plans | `DashboardBilling` |
| `/dashboard/webhooks` | Webhooks | `DashboardWebhooks` |
| `/dashboard/settings` | Settings | `DashboardSettings` |
| `/login` | Login | `AuthLogin` |
| `/signup` | Signup | `AuthSignup` |

---

## 2. Sidebar

### Component

**File**: `packages/dashboard/src/components/Sidebar.tsx`

```tsx
<aside className="fixed left-0 top-0 bottom-0 w-60 bg-[#080B12] border-r border-white/[0.06] flex flex-col z-40">
  {/* Logo */}
  <div className="p-5 border-b border-white/[0.06]">
    <Logo className="h-7" />
  </div>

  {/* Org badge */}
  <div className="px-4 py-3 mx-3 mt-3 rounded-lg bg-white/[0.03] border border-white/[0.06]">
    <div className="flex items-center gap-3">
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-white text-xs font-bold">
        {org.name[0]}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white truncate">{org.name}</p>
        <p className="text-[10px] uppercase tracking-widest text-slate-500">{org.plan}</p>
      </div>
      <ChevronDown className="w-4 h-4 text-slate-500" />
    </div>
  </div>

  {/* Navigation */}
  <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
    {NAV_ITEMS.map(item => (
      <SidebarNavItem
        key={item.path}
        icon={item.icon}
        label={item.label}
        path={item.path}
        active={location.pathname === item.path}
        badge={item.badge}
      />
    ))}
  </nav>

  {/* Plan usage mini-indicator */}
  <div className="px-4 py-4 border-t border-white/[0.06]">
    <div className="flex items-center justify-between mb-1.5">
      <span className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold">
        API Usage
      </span>
      <span className="text-xs text-slate-400 tabular-nums">
        {usage.current.toLocaleString()}/{usage.limit.toLocaleString()}
      </span>
    </div>
    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
      <div
        className={cn(
          "h-full rounded-full transition-all duration-500",
          usagePercent > 90
            ? "bg-red-500"
            : usagePercent > 70
              ? "bg-yellow-500"
              : "bg-gradient-to-r from-indigo-500 to-cyan-500"
        )}
        style={{ width: `${Math.min(usagePercent, 100)}%` }}
      />
    </div>
  </div>
</aside>
```

### Nav Items

```ts
const NAV_ITEMS = [
  { icon: LayoutGrid, label: 'Projects', path: '/dashboard' },
  { icon: Key, label: 'API Keys', path: '/dashboard/api-keys' },
  { icon: BarChart3, label: 'Usage', path: '/dashboard/usage' },
  { icon: CreditCard, label: 'Billing', path: '/dashboard/billing' },
  { icon: Webhook, label: 'Webhooks', path: '/dashboard/webhooks' },
  { icon: Settings, label: 'Settings', path: '/dashboard/settings' },
];
```

### SidebarNavItem Component

```tsx
<a
  href={path}
  className={cn(
    "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200",
    active
      ? "bg-indigo-500/10 text-indigo-300 border border-indigo-500/20"
      : "text-slate-400 hover:bg-white/[0.03] hover:text-slate-200"
  )}
>
  <item.icon className={cn("w-4.5 h-4.5", active ? "text-indigo-400" : "text-slate-500")} />
  <span>{label}</span>
  {badge && (
    <span className="ml-auto px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/20 text-indigo-400">
      {badge}
    </span>
  )}
</a>
```

---

## 3. Top Bar

**File**: `packages/dashboard/src/components/TopBar.tsx`

```tsx
<header className="sticky top-0 z-30 h-14 bg-[#0A0E17]/80 backdrop-blur-xl border-b border-white/[0.06] flex items-center px-6">
  {/* Breadcrumbs */}
  <Breadcrumbs items={breadcrumbs} />

  {/* Spacer */}
  <div className="flex-1" />

  {/* Search */}
  <button
    onClick={() => setSearchOpen(true)}
    className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.06] text-sm text-slate-500 hover:bg-white/[0.05] transition-colors mr-3"
  >
    <Search className="w-4 h-4" />
    <span>Search...</span>
    <kbd className="ml-4 px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-mono text-slate-600">
      ⌘K
    </kbd>
  </button>

  {/* Notifications */}
  <button className="relative p-2 rounded-lg hover:bg-white/[0.05] transition-colors mr-2">
    <Bell className="w-4.5 h-4.5 text-slate-400" />
    {unreadCount > 0 && (
      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-indigo-500" />
    )}
  </button>

  {/* User menu */}
  <UserMenu user={user} />
</header>
```

### Breadcrumbs Component

```tsx
// packages/dashboard/src/components/Breadcrumbs.tsx
<nav className="flex items-center gap-2 text-sm">
  {items.map((item, i) => (
    <React.Fragment key={item.path}>
      {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-600" />}
      {i === items.length - 1 ? (
        <span className="text-white font-medium">{item.label}</span>
      ) : (
        <a href={item.path} className="text-slate-500 hover:text-slate-300 transition-colors">
          {item.label}
        </a>
      )}
    </React.Fragment>
  ))}
</nav>
```

---

## 4. Projects Page

**File**: `packages/dashboard/src/pages/Projects.tsx`

### Page Header

```tsx
<div className="flex items-center justify-between mb-8">
  <div>
    <h1 className="text-2xl font-bold text-white font-[Manrope]">Projects</h1>
    <p className="mt-1 text-sm text-slate-400">Manage your avatar projects and integrations.</p>
  </div>
  <button className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 transition-colors flex items-center gap-2">
    <Plus className="w-4 h-4" />
    New Project
  </button>
</div>
```

### Project Card Grid

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
  {projects.map(project => (
    <ProjectCard key={project.id} project={project} />
  ))}
</div>
```

### ProjectCard Component

```tsx
// packages/dashboard/src/components/ProjectCard.tsx
<div className="group p-5 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:bg-white/[0.05] hover:border-white/[0.10] transition-all duration-200 cursor-pointer">
  {/* Avatar preview row */}
  <div className="flex items-center gap-2 mb-4">
    {project.recentAvatars.slice(0, 4).map((avatar, i) => (
      <div
        key={avatar.id}
        className="w-10 h-10 rounded-lg bg-slate-800 overflow-hidden border border-white/[0.06]"
        style={{ marginLeft: i > 0 ? '-8px' : 0, zIndex: 4 - i }}
      >
        <img src={avatar.thumbnailUrl} className="w-full h-full object-cover" alt="" />
      </div>
    ))}
    {project.avatarCount > 4 && (
      <div className="w-10 h-10 rounded-lg bg-white/[0.06] border border-white/[0.06] flex items-center justify-center text-xs text-slate-400 font-medium" style={{ marginLeft: '-8px' }}>
        +{project.avatarCount - 4}
      </div>
    )}
  </div>

  {/* Project name + description */}
  <h3 className="text-base font-semibold text-white group-hover:text-indigo-300 transition-colors">
    {project.name}
  </h3>
  <p className="mt-1 text-xs text-slate-500 line-clamp-2">{project.description}</p>

  {/* Domain info */}
  {project.domain && (
    <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
      <Globe className="w-3.5 h-3.5" />
      <span>{project.domain}</span>
    </div>
  )}

  {/* Quick actions + stats */}
  <div className="mt-4 flex items-center justify-between">
    <div className="flex items-center gap-3 text-xs text-slate-500">
      <span className="flex items-center gap-1">
        <Users className="w-3.5 h-3.5" />
        {project.avatarCount} avatars
      </span>
      <span className="flex items-center gap-1">
        <Activity className="w-3.5 h-3.5" />
        {project.apiCalls.toLocaleString()} calls
      </span>
    </div>
    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
      <button className="p-1.5 rounded-md hover:bg-white/[0.06] text-slate-400 hover:text-white transition-colors">
        <Settings className="w-3.5 h-3.5" />
      </button>
      <button className="p-1.5 rounded-md hover:bg-white/[0.06] text-slate-400 hover:text-white transition-colors">
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</div>
```

---

## 5. API Keys Page

**File**: `packages/dashboard/src/pages/ApiKeys.tsx`

### Layout

```tsx
<div>
  <PageHeader
    title="API Keys"
    subtitle="Manage authentication keys for your Morphaze integrations."
    action={
      <button onClick={() => setShowCreateModal(true)} className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 transition-colors flex items-center gap-2">
        <Plus className="w-4 h-4" />
        Create Key
      </button>
    }
  />

  {/* Keys list */}
  <div className="space-y-3">
    {keys.map(key => (
      <ApiKeyRow key={key.id} apiKey={key} onRevoke={handleRevoke} onRotate={handleRotate} />
    ))}
  </div>
</div>
```

### ApiKeyRow Component

```tsx
// packages/dashboard/src/components/ApiKeyRow.tsx
<div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
  <div className="flex items-center justify-between">
    <div className="flex items-center gap-3">
      <div className={cn(
        "w-2 h-2 rounded-full",
        apiKey.active ? "bg-green-400" : "bg-slate-600"
      )} />
      <div>
        <p className="text-sm font-medium text-white">{apiKey.name}</p>
        <p className="text-xs text-slate-500 mt-0.5">
          Created {formatDate(apiKey.createdAt)} · Last used {formatRelative(apiKey.lastUsed)}
        </p>
      </div>
    </div>
    <div className="flex items-center gap-2">
      <RotateCcw
        className="w-4 h-4 text-slate-500 hover:text-yellow-400 cursor-pointer transition-colors"
        onClick={() => onRotate(apiKey.id)}
        title="Rotate key"
      />
      <Trash2
        className="w-4 h-4 text-slate-500 hover:text-red-400 cursor-pointer transition-colors"
        onClick={() => onRevoke(apiKey.id)}
        title="Revoke key"
      />
    </div>
  </div>

  {/* Key display */}
  <div className="mt-3 flex items-center gap-2">
    <div className="flex-1 px-3 py-2 rounded-lg bg-[#0D1117] border border-white/[0.06] font-mono text-xs text-slate-400">
      {revealed[apiKey.id]
        ? apiKey.key
        : `${apiKey.prefix}${'•'.repeat(32)}`
      }
    </div>
    <button
      onClick={() => toggleReveal(apiKey.id)}
      className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] text-slate-400 hover:text-white transition-colors"
      title={revealed[apiKey.id] ? "Hide" : "Reveal"}
    >
      {revealed[apiKey.id] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
    <button
      onClick={() => copyToClipboard(apiKey.key)}
      className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] text-slate-400 hover:text-white transition-colors"
      title="Copy"
    >
      {copied[apiKey.id] ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
    </button>
  </div>

  {/* Permissions */}
  <div className="mt-3 flex flex-wrap gap-1.5">
    {apiKey.permissions.map(perm => (
      <span
        key={perm}
        className="px-2 py-0.5 rounded text-[10px] uppercase tracking-wider bg-white/[0.05] text-slate-400 font-medium"
      >
        {perm}
      </span>
    ))}
  </div>
</div>
```

### Permissions Matrix (Create/Edit Modal)

```tsx
// packages/dashboard/src/components/PermissionsMatrix.tsx
const PERMISSIONS = [
  { id: 'avatar:create', label: 'Create Avatars', description: 'Generate new avatars from photos' },
  { id: 'avatar:read', label: 'Read Avatars', description: 'Fetch avatar data and metadata' },
  { id: 'avatar:delete', label: 'Delete Avatars', description: 'Remove avatars permanently' },
  { id: 'avatar:export', label: 'Export Avatars', description: 'Download avatar files' },
  { id: 'project:manage', label: 'Manage Projects', description: 'Create, update, delete projects' },
  { id: 'webhook:manage', label: 'Manage Webhooks', description: 'Configure webhook endpoints' },
  { id: 'usage:read', label: 'Read Usage', description: 'View usage statistics' },
];

<div className="space-y-2">
  {PERMISSIONS.map(perm => (
    <label
      key={perm.id}
      className={cn(
        "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all duration-200",
        selected.includes(perm.id)
          ? "bg-indigo-500/10 border-indigo-500/30"
          : "bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04]"
      )}
    >
      <input
        type="checkbox"
        checked={selected.includes(perm.id)}
        onChange={() => togglePermission(perm.id)}
        className="w-4 h-4 rounded border-slate-600 bg-transparent text-indigo-500 focus:ring-indigo-500 focus:ring-offset-0"
      />
      <div>
        <p className="text-sm text-white font-medium">{perm.label}</p>
        <p className="text-xs text-slate-500">{perm.description}</p>
      </div>
    </label>
  ))}
</div>
```

---

## 6. Usage Page

**File**: `packages/dashboard/src/pages/Usage.tsx`

### Layout

```tsx
<div>
  <PageHeader title="Usage & Analytics" subtitle="Monitor your API usage and performance." />

  {/* Overview stat cards */}
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
    <StatCard label="API Calls (30d)" value="12,847" change={+14.2} icon={<Activity />} />
    <StatCard label="Avatars Created" value="1,293" change={+8.7} icon={<Users />} />
    <StatCard label="Avg Response Time" value="342ms" change={-5.1} icon={<Zap />} />
    <StatCard label="Error Rate" value="0.12%" change={-22.3} icon={<AlertCircle />} />
  </div>

  {/* Usage chart */}
  <div className="p-6 rounded-xl bg-white/[0.03] border border-white/[0.06] mb-6">
    <div className="flex items-center justify-between mb-6">
      <h3 className="text-sm font-semibold text-white">API Calls Over Time</h3>
      <div className="flex gap-1">
        {['7d', '30d', '90d'].map(range => (
          <button
            key={range}
            onClick={() => setTimeRange(range)}
            className={cn(
              "px-3 py-1 rounded-md text-xs font-medium transition-colors",
              timeRange === range
                ? "bg-indigo-500/20 text-indigo-300"
                : "text-slate-500 hover:text-slate-300"
            )}
          >
            {range}
          </button>
        ))}
      </div>
    </div>
    <UsageChart data={chartData} timeRange={timeRange} />
  </div>

  {/* Quota progress bars */}
  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
    <QuotaBar label="API Calls" used={12847} limit={100000} unit="calls" />
    <QuotaBar label="Avatars" used={1293} limit={5000} unit="avatars" />
    <QuotaBar label="Storage" used={4.2} limit={50} unit="GB" />
    <QuotaBar label="Bandwidth" used={12.8} limit={100} unit="GB" />
  </div>

  {/* Endpoint analytics table */}
  <div className="p-6 rounded-xl bg-white/[0.03] border border-white/[0.06] mb-6">
    <h3 className="text-sm font-semibold text-white mb-4">Endpoint Breakdown</h3>
    <EndpointTable data={endpointData} />
  </div>

  {/* Geographic breakdown */}
  <div className="p-6 rounded-xl bg-white/[0.03] border border-white/[0.06]">
    <h3 className="text-sm font-semibold text-white mb-4">Geographic Distribution</h3>
    <GeoBreakdown data={geoData} />
  </div>
</div>
```

### StatCard Component

```tsx
// packages/dashboard/src/components/StatCard.tsx
<div className="p-5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
  <div className="flex items-center justify-between mb-3">
    <div className="w-9 h-9 rounded-lg bg-indigo-500/10 flex items-center justify-center">
      {icon} {/* className="w-4.5 h-4.5 text-indigo-400" */}
    </div>
    <div className={cn(
      "flex items-center gap-1 text-xs font-medium",
      change > 0 ? "text-green-400" : "text-red-400"
    )}>
      {change > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {Math.abs(change)}%
    </div>
  </div>
  <p className="text-2xl font-bold text-white font-[Manrope] tabular-nums">{value}</p>
  <p className="mt-1 text-xs text-slate-500">{label}</p>
</div>
```

### QuotaBar Component

```tsx
// packages/dashboard/src/components/QuotaBar.tsx
<div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
  <div className="flex items-center justify-between mb-2">
    <span className="text-sm font-medium text-white">{label}</span>
    <span className="text-xs text-slate-400 tabular-nums">
      {formatNumber(used)} / {formatNumber(limit)} {unit}
    </span>
  </div>
  <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
    <div
      className={cn(
        "h-full rounded-full transition-all duration-700 ease-out",
        percent > 90
          ? "bg-red-500"
          : percent > 70
            ? "bg-yellow-500"
            : "bg-gradient-to-r from-indigo-500 to-cyan-500"
      )}
      style={{ width: `${Math.min(percent, 100)}%` }}
    />
  </div>
  {percent > 80 && (
    <p className="mt-1.5 text-[10px] text-yellow-400 flex items-center gap-1">
      <AlertTriangle className="w-3 h-3" />
      {percent > 90 ? 'Approaching limit' : 'Usage is high'}
    </p>
  )}
</div>
```

### EndpointTable Component

```tsx
// packages/dashboard/src/components/EndpointTable.tsx
const COLUMNS = ['Endpoint', 'Method', 'Calls', 'Avg Latency', 'P95 Latency', 'Error Rate'];

<table className="w-full">
  <thead>
    <tr className="border-b border-white/[0.06]">
      {COLUMNS.map(col => (
        <th key={col} className="text-left py-2.5 px-3 text-[10px] uppercase tracking-widest text-slate-500 font-semibold">
          {col}
        </th>
      ))}
    </tr>
  </thead>
  <tbody>
    {data.map(row => (
      <tr key={row.endpoint} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition-colors">
        <td className="py-3 px-3 font-mono text-xs text-indigo-400">{row.endpoint}</td>
        <td className="py-3 px-3">
          <MethodBadge method={row.method} />
        </td>
        <td className="py-3 px-3 text-sm text-white tabular-nums">{row.calls.toLocaleString()}</td>
        <td className="py-3 px-3 text-sm text-slate-400 tabular-nums">{row.avgLatency}ms</td>
        <td className="py-3 px-3 text-sm text-slate-400 tabular-nums">{row.p95Latency}ms</td>
        <td className="py-3 px-3">
          <span className={cn(
            "text-sm tabular-nums",
            row.errorRate > 1 ? "text-red-400" : row.errorRate > 0.5 ? "text-yellow-400" : "text-green-400"
          )}>
            {row.errorRate}%
          </span>
        </td>
      </tr>
    ))}
  </tbody>
</table>
```

### MethodBadge

```tsx
const METHOD_STYLES = {
  GET: 'bg-green-500/10 text-green-400 border-green-500/20',
  POST: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  PUT: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  DELETE: 'bg-red-500/10 text-red-400 border-red-500/20',
};

<span className={cn(
  "px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase border",
  METHOD_STYLES[method]
)}>
  {method}
</span>
```

### GeoBreakdown

A horizontal bar chart showing top regions by request volume.

```tsx
<div className="space-y-3">
  {geoData.map(region => (
    <div key={region.name} className="flex items-center gap-3">
      <span className="w-8 text-center text-lg">{region.flag}</span>
      <span className="w-32 text-sm text-slate-300 truncate">{region.name}</span>
      <div className="flex-1 h-2 rounded-full bg-white/[0.06] overflow-hidden">
        <div
          className="h-full rounded-full bg-indigo-500/60"
          style={{ width: `${(region.calls / maxCalls) * 100}%` }}
        />
      </div>
      <span className="w-16 text-right text-xs text-slate-400 tabular-nums">
        {region.calls.toLocaleString()}
      </span>
    </div>
  ))}
</div>
```

### UsageChart

Use Recharts or a lightweight charting solution.

```tsx
// packages/dashboard/src/components/UsageChart.tsx
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

<ResponsiveContainer width="100%" height={280}>
  <AreaChart data={data}>
    <defs>
      <linearGradient id="usageGradient" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#6366F1" stopOpacity={0.3} />
        <stop offset="100%" stopColor="#6366F1" stopOpacity={0} />
      </linearGradient>
    </defs>
    <XAxis
      dataKey="date"
      axisLine={false}
      tickLine={false}
      tick={{ fontSize: 11, fill: '#475569' }}
    />
    <YAxis
      axisLine={false}
      tickLine={false}
      tick={{ fontSize: 11, fill: '#475569' }}
      width={40}
    />
    <Tooltip content={<CustomTooltip />} />
    <Area
      type="monotone"
      dataKey="calls"
      stroke="#6366F1"
      strokeWidth={2}
      fill="url(#usageGradient)"
    />
  </AreaChart>
</ResponsiveContainer>
```

Chart tooltip: dark card (`bg-[#0D1220] border border-white/[0.1]`), value in white, date in slate-400.

---

## 7. Billing Page

**File**: `packages/dashboard/src/pages/Billing.tsx`

### Layout

```tsx
<div>
  <PageHeader title="Billing & Plans" subtitle="Manage your subscription, view invoices, and compare plans." />

  {/* Current plan highlight */}
  <CurrentPlanCard plan={currentPlan} nextBillingDate={nextBilling} />

  {/* Plan comparison */}
  <PlanComparisonMatrix currentPlan={currentPlan.id} onUpgrade={handleUpgrade} />

  {/* Payment method */}
  <PaymentMethodCard method={paymentMethod} onUpdate={handleUpdatePayment} />

  {/* Invoice history */}
  <InvoiceHistory invoices={invoices} />
</div>
```

### CurrentPlanCard

```tsx
<div className="p-6 rounded-xl bg-gradient-to-r from-indigo-500/10 to-cyan-500/10 border border-indigo-500/20 mb-8">
  <div className="flex items-center justify-between">
    <div>
      <span className="text-xs uppercase tracking-widest text-indigo-400 font-semibold">
        Current Plan
      </span>
      <h3 className="mt-1 text-2xl font-bold text-white font-[Manrope]">{plan.name}</h3>
      <p className="mt-1 text-sm text-slate-400">
        ${plan.price}/month · Next billing: {formatDate(nextBillingDate)}
      </p>
    </div>
    <button className="px-4 py-2 rounded-lg border border-indigo-500/40 text-indigo-300 text-sm font-medium hover:bg-indigo-500/10 transition-colors">
      Manage Subscription
    </button>
  </div>
</div>
```

### PlanComparisonMatrix

A full feature comparison table across all tiers.

```tsx
// packages/dashboard/src/components/PlanComparisonMatrix.tsx
const FEATURES = [
  { label: 'Avatars per month', free: '3', pro: 'Unlimited', enterprise: 'Unlimited' },
  { label: 'API calls per month', free: '100', pro: '10,000', enterprise: 'Unlimited' },
  { label: 'Export formats', free: 'GLB', pro: 'GLB, FBX, USD, VRM', enterprise: 'All + custom' },
  { label: 'Texture resolution', free: '1K', pro: '4K', enterprise: '8K' },
  { label: 'SDK access', free: 'Embed widget', pro: 'Full SDK', enterprise: 'Full SDK + SLA' },
  { label: 'Support', free: 'Community', pro: 'Email (24h)', enterprise: 'Dedicated' },
  { label: 'Custom branding', free: false, pro: true, enterprise: true },
  { label: 'Webhooks', free: false, pro: true, enterprise: true },
  { label: 'Team members', free: '1', pro: '5', enterprise: 'Unlimited' },
  { label: 'Analytics', free: 'Basic', pro: 'Advanced', enterprise: 'Full + export' },
  { label: 'SLA', free: false, pro: false, enterprise: '99.9%' },
  { label: 'Self-hosted option', free: false, pro: false, enterprise: true },
];

// Render as a table with:
// - th: plan names with price
// - td: feature values (boolean → Check/X icon, string → text)
// - Current plan column highlighted with bg-indigo-500/5
// - Upgrade CTA button in each non-current column header
```

### InvoiceHistory

```tsx
<div className="mt-8 p-6 rounded-xl bg-white/[0.03] border border-white/[0.06]">
  <h3 className="text-sm font-semibold text-white mb-4">Invoice History</h3>
  <table className="w-full">
    <thead>
      <tr className="border-b border-white/[0.06]">
        <th className="text-left py-2 text-[10px] uppercase tracking-widest text-slate-500">Date</th>
        <th className="text-left py-2 text-[10px] uppercase tracking-widest text-slate-500">Description</th>
        <th className="text-left py-2 text-[10px] uppercase tracking-widest text-slate-500">Amount</th>
        <th className="text-left py-2 text-[10px] uppercase tracking-widest text-slate-500">Status</th>
        <th className="text-right py-2 text-[10px] uppercase tracking-widest text-slate-500">Invoice</th>
      </tr>
    </thead>
    <tbody>
      {invoices.map(inv => (
        <tr key={inv.id} className="border-b border-white/[0.04]">
          <td className="py-3 text-sm text-slate-300">{formatDate(inv.date)}</td>
          <td className="py-3 text-sm text-slate-400">{inv.description}</td>
          <td className="py-3 text-sm text-white font-medium tabular-nums">${inv.amount}</td>
          <td className="py-3">
            <StatusBadge status={inv.status} />
          </td>
          <td className="py-3 text-right">
            <a href={inv.pdfUrl} className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors">
              Download PDF
            </a>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
</div>
```

---

## 8. Webhooks Page

**File**: `packages/dashboard/src/pages/Webhooks.tsx` (new file, currently not listed)

### Layout

```tsx
<div>
  <PageHeader
    title="Webhooks"
    subtitle="Receive real-time notifications for avatar events."
    action={
      <button onClick={() => setShowCreateModal(true)} className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 transition-colors flex items-center gap-2">
        <Plus className="w-4 h-4" />
        Add Endpoint
      </button>
    }
  />

  {/* Endpoint list */}
  <div className="space-y-4 mb-8">
    {endpoints.map(ep => (
      <WebhookEndpointCard key={ep.id} endpoint={ep} />
    ))}
  </div>

  {/* Event log */}
  <div className="p-6 rounded-xl bg-white/[0.03] border border-white/[0.06]">
    <h3 className="text-sm font-semibold text-white mb-4">Recent Deliveries</h3>
    <WebhookEventLog events={events} />
  </div>
</div>
```

### WebhookEndpointCard

```tsx
// packages/dashboard/src/components/WebhookEndpointCard.tsx
<div className="p-5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
  <div className="flex items-center justify-between mb-3">
    <div className="flex items-center gap-3">
      <div className={cn(
        "w-2.5 h-2.5 rounded-full",
        endpoint.active ? "bg-green-400" : "bg-slate-600"
      )} />
      <span className="font-mono text-sm text-white">{endpoint.url}</span>
    </div>
    <div className="flex items-center gap-2">
      <button className="p-1.5 rounded-md hover:bg-white/[0.06] text-slate-400 hover:text-white transition-colors">
        <Pencil className="w-3.5 h-3.5" />
      </button>
      <button className="p-1.5 rounded-md hover:bg-white/[0.06] text-slate-400 hover:text-red-400 transition-colors">
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>

  {/* Subscribed events */}
  <div className="flex flex-wrap gap-1.5 mb-3">
    {endpoint.events.map(event => (
      <span
        key={event}
        className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/[0.05] text-slate-400"
      >
        {event}
      </span>
    ))}
  </div>

  {/* Delivery stats */}
  <div className="flex items-center gap-4 text-xs text-slate-500">
    <span className="flex items-center gap-1">
      <Check className="w-3 h-3 text-green-400" />
      {endpoint.successCount} delivered
    </span>
    <span className="flex items-center gap-1">
      <X className="w-3 h-3 text-red-400" />
      {endpoint.failCount} failed
    </span>
    <span>
      Last delivery: {formatRelative(endpoint.lastDelivery)}
    </span>
  </div>
</div>
```

### WebhookEventLog

```tsx
// packages/dashboard/src/components/WebhookEventLog.tsx
<div className="space-y-2">
  {events.map(event => (
    <div
      key={event.id}
      className="flex items-center gap-3 p-3 rounded-lg hover:bg-white/[0.03] transition-colors cursor-pointer"
      onClick={() => setSelectedEvent(event)}
    >
      {/* Status icon */}
      <div className={cn(
        "w-6 h-6 rounded-full flex items-center justify-center",
        event.status === 'success'
          ? "bg-green-500/20 text-green-400"
          : event.status === 'failed'
            ? "bg-red-500/20 text-red-400"
            : "bg-yellow-500/20 text-yellow-400"
      )}>
        {event.status === 'success' ? <Check className="w-3 h-3" /> :
         event.status === 'failed' ? <X className="w-3 h-3" /> :
         <Clock className="w-3 h-3" />}
      </div>

      {/* Event type */}
      <span className="font-mono text-xs text-indigo-400 w-36">{event.type}</span>

      {/* HTTP status */}
      <StatusCodeBadge code={event.httpStatus} />

      {/* Timestamp */}
      <span className="text-xs text-slate-500 ml-auto tabular-nums">
        {formatTimestamp(event.timestamp)}
      </span>

      {/* Retry button (for failed events) */}
      {event.status === 'failed' && (
        <button
          onClick={(e) => { e.stopPropagation(); handleRetry(event.id); }}
          className="px-2 py-1 rounded text-[10px] font-medium bg-white/[0.05] text-slate-400 hover:text-white transition-colors"
        >
          Retry
        </button>
      )}
    </div>
  ))}
</div>
```

### StatusCodeBadge

```tsx
const getStatusColor = (code: number) => {
  if (code >= 200 && code < 300) return 'text-green-400';
  if (code >= 300 && code < 400) return 'text-yellow-400';
  if (code >= 400 && code < 500) return 'text-orange-400';
  return 'text-red-400';
};

<span className={cn("font-mono text-xs tabular-nums", getStatusColor(code))}>
  {code}
</span>
```

### Webhook Events Available

```ts
const WEBHOOK_EVENTS = [
  { id: 'avatar.created', description: 'An avatar has been created' },
  { id: 'avatar.updated', description: 'An avatar has been modified' },
  { id: 'avatar.deleted', description: 'An avatar has been deleted' },
  { id: 'avatar.exported', description: 'An avatar has been exported' },
  { id: 'project.created', description: 'A project has been created' },
  { id: 'project.deleted', description: 'A project has been deleted' },
  { id: 'usage.threshold', description: 'Usage threshold reached (70%, 90%, 100%)' },
  { id: 'key.rotated', description: 'An API key has been rotated' },
];
```

---

## 9. Settings Page

**File**: `packages/dashboard/src/pages/Settings.tsx` (new file)

### Tab Structure

```tsx
const SETTINGS_TABS = [
  { id: 'organization', label: 'Organization', icon: Building2 },
  { id: 'branding', label: 'Branding', icon: Palette },
  { id: 'domains', label: 'Domains', icon: Globe },
  { id: 'team', label: 'Team Members', icon: Users },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

<div>
  <PageHeader title="Settings" subtitle="Configure your organization and integration preferences." />

  <div className="flex gap-6">
    {/* Settings nav */}
    <div className="w-48 space-y-1">
      {SETTINGS_TABS.map(tab => (
        <button
          key={tab.id}
          onClick={() => setActiveTab(tab.id)}
          className={cn(
            "w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors",
            activeTab === tab.id
              ? "bg-indigo-500/10 text-indigo-300"
              : "text-slate-400 hover:bg-white/[0.03]"
          )}
        >
          <tab.icon className="w-4 h-4" />
          {tab.label}
        </button>
      ))}
    </div>

    {/* Settings content */}
    <div className="flex-1">
      {renderSettingsTab(activeTab)}
    </div>
  </div>
</div>
```

### Organization Settings

```tsx
// Form fields
<SettingsSection title="Organization Details">
  <FormField label="Organization Name" value={org.name} onChange={...} />
  <FormField label="Organization Slug" value={org.slug} onChange={...} helper="Used in API endpoints: api.morphaze.com/v1/org/{slug}/..." />
  <FormField label="Contact Email" type="email" value={org.email} onChange={...} />
  <FormField label="Website" type="url" value={org.website} onChange={...} />
</SettingsSection>
```

### Branding Settings

```tsx
<SettingsSection title="Custom Branding">
  <div className="space-y-4">
    <LogoUploader label="Logo" current={org.logoUrl} onUpload={handleLogoUpload} />
    <ColorPicker label="Primary Color" value={org.primaryColor} onChange={...} />
    <ColorPicker label="Background Color" value={org.bgColor} onChange={...} />
    <Toggle label="Show 'Powered by Morphaze'" checked={org.showBranding} onChange={...} />
  </div>
</SettingsSection>
```

### Team Members

```tsx
<SettingsSection title="Team Members" action={<InviteButton />}>
  <div className="space-y-2">
    {members.map(member => (
      <div key={member.id} className="flex items-center justify-between p-3 rounded-lg bg-white/[0.02] border border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-white text-xs font-bold">
            {member.name[0]}
          </div>
          <div>
            <p className="text-sm text-white">{member.name}</p>
            <p className="text-xs text-slate-500">{member.email}</p>
          </div>
        </div>
        <RoleSelector
          role={member.role}
          onChange={(role) => updateRole(member.id, role)}
          roles={['admin', 'developer', 'viewer']}
        />
      </div>
    ))}
  </div>
</SettingsSection>
```

### Notification Settings

```tsx
<SettingsSection title="Notifications">
  <div className="space-y-3">
    <NotificationToggle label="Usage alerts" description="Notify when usage exceeds 70%, 90%, 100%" checked={notif.usage} onChange={...} />
    <NotificationToggle label="Weekly digest" description="Summary of API usage and avatar creation" checked={notif.digest} onChange={...} />
    <NotificationToggle label="Security alerts" description="API key rotation, new team members" checked={notif.security} onChange={...} />
    <NotificationToggle label="Product updates" description="New features, SDK releases, changelog" checked={notif.product} onChange={...} />
  </div>
</SettingsSection>
```

---

## 10. Authentication

### Login Page

**File**: `packages/dashboard/src/pages/Auth/Login.tsx`

```tsx
<div className="min-h-screen bg-[#0A0E17] flex items-center justify-center px-4">
  <div className="w-full max-w-sm">
    {/* Logo */}
    <div className="text-center mb-8">
      <Logo className="h-8 mx-auto mb-4" />
      <h1 className="text-xl font-semibold text-white font-[Manrope]">Welcome back</h1>
      <p className="mt-1 text-sm text-slate-400">Sign in to your Morphaze account</p>
    </div>

    {/* Social auth */}
    <div className="space-y-2 mb-6">
      <SocialAuthButton provider="google" label="Continue with Google" />
      <SocialAuthButton provider="github" label="Continue with GitHub" />
    </div>

    {/* Divider */}
    <div className="flex items-center gap-3 mb-6">
      <div className="flex-1 h-px bg-white/[0.06]" />
      <span className="text-xs text-slate-500">OR</span>
      <div className="flex-1 h-px bg-white/[0.06]" />
    </div>

    {/* Email form */}
    <form onSubmit={handleLogin} className="space-y-4">
      <FormInput label="Email" type="email" placeholder="you@company.com" value={email} onChange={setEmail} />
      <FormInput label="Password" type="password" placeholder="••••••••" value={password} onChange={setPassword} />

      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm text-slate-400 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 rounded border-slate-600 bg-transparent text-indigo-500" />
          Remember me
        </label>
        <a href="/forgot-password" className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors">
          Forgot password?
        </a>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full py-2.5 rounded-lg bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 transition-colors disabled:opacity-50"
      >
        {loading ? 'Signing in...' : 'Sign In'}
      </button>
    </form>

    <p className="mt-6 text-center text-sm text-slate-500">
      Don't have an account?{' '}
      <a href="/signup" className="text-indigo-400 hover:text-indigo-300 transition-colors">
        Sign up
      </a>
    </p>
  </div>
</div>
```

### SocialAuthButton

```tsx
// packages/dashboard/src/components/SocialAuthButton.tsx
const PROVIDER_CONFIG = {
  google: { icon: GoogleIcon, bg: 'bg-white/[0.05] hover:bg-white/[0.08]', text: 'text-white' },
  github: { icon: GithubIcon, bg: 'bg-white/[0.05] hover:bg-white/[0.08]', text: 'text-white' },
};

<button
  onClick={() => supabase.auth.signInWithOAuth({ provider })}
  className={cn(
    "w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-white/[0.06] text-sm font-medium transition-colors",
    config.bg, config.text
  )}
>
  <config.icon className="w-4.5 h-4.5" />
  {label}
</button>
```

### Supabase Integration

```ts
// packages/dashboard/src/lib/supabase.ts
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
```

Auth state managed via:
```ts
// packages/dashboard/src/hooks/useAuth.ts
function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => setUser(session?.user ?? null)
    );

    return () => subscription.unsubscribe();
  }, []);

  return { user, loading, signOut: () => supabase.auth.signOut() };
}
```

---

## 11. Shared Components

### FormInput

```tsx
// packages/dashboard/src/components/ui/FormInput.tsx
<div>
  <label className="block text-xs uppercase tracking-widest text-slate-500 font-semibold mb-1.5">
    {label}
  </label>
  <input
    type={type}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    placeholder={placeholder}
    className={cn(
      "w-full px-3 py-2 rounded-lg text-sm text-white placeholder-slate-600",
      "bg-white/[0.03] border border-white/[0.06]",
      "focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500/40",
      "transition-all duration-200"
    )}
  />
  {helper && <p className="mt-1 text-xs text-slate-500">{helper}</p>}
  {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
</div>
```

### StatusBadge

```tsx
// packages/dashboard/src/components/ui/StatusBadge.tsx
const STATUS_STYLES = {
  active: 'bg-green-500/10 text-green-400 border-green-500/20',
  inactive: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  paid: 'bg-green-500/10 text-green-400 border-green-500/20',
  pending: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  failed: 'bg-red-500/10 text-red-400 border-red-500/20',
  overdue: 'bg-red-500/10 text-red-400 border-red-500/20',
};

<span className={cn(
  "px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border",
  STATUS_STYLES[status]
)}>
  {status}
</span>
```

### SettingsSection

```tsx
// packages/dashboard/src/components/ui/SettingsSection.tsx
<div className="p-6 rounded-xl bg-white/[0.03] border border-white/[0.06] mb-6">
  <div className="flex items-center justify-between mb-4">
    <h3 className="text-sm font-semibold text-white">{title}</h3>
    {action}
  </div>
  {children}
</div>
```

### PageHeader

```tsx
// packages/dashboard/src/components/PageHeader.tsx
<div className="flex items-center justify-between mb-8">
  <div>
    <h1 className="text-2xl font-bold text-white font-[Manrope]">{title}</h1>
    {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
  </div>
  {action}
</div>
```

### DataTable (generic)

```tsx
// packages/dashboard/src/components/ui/DataTable.tsx
interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: string;
}

<table className="w-full">
  <thead>
    <tr className="border-b border-white/[0.06]">
      {columns.map(col => (
        <th
          key={col.key}
          className={cn(
            "py-2.5 px-3 text-[10px] uppercase tracking-widest text-slate-500 font-semibold",
            col.align === 'right' ? 'text-right' : 'text-left'
          )}
          style={col.width ? { width: col.width } : undefined}
        >
          {col.label}
        </th>
      ))}
    </tr>
  </thead>
  <tbody>
    {data.map((row, i) => (
      <tr key={i} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition-colors">
        {columns.map(col => (
          <td
            key={col.key}
            className={cn("py-3 px-3", col.align === 'right' ? 'text-right' : 'text-left')}
          >
            {col.render(row)}
          </td>
        ))}
      </tr>
    ))}
  </tbody>
</table>
```

### ProgressIndicator (circular)

```tsx
// packages/dashboard/src/components/ui/CircularProgress.tsx
<svg width={size} height={size} className="transform -rotate-90">
  {/* Background circle */}
  <circle
    cx={size / 2} cy={size / 2} r={radius}
    fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={strokeWidth}
  />
  {/* Progress arc */}
  <circle
    cx={size / 2} cy={size / 2} r={radius}
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeDasharray={circumference}
    strokeDashoffset={circumference * (1 - percent / 100)}
    strokeLinecap="round"
    className="transition-all duration-700 ease-out"
  />
</svg>
```

---

## 12. Responsive Behavior

| Breakpoint | Changes |
|---|---|
| `< 768px` | Sidebar becomes a slide-out drawer (hamburger button in top bar). Content takes full width. Card grids go single-column. |
| `768-1024px` | Sidebar collapses to icon-only (56px). Card grids go 2-column. |
| `> 1024px` | Full sidebar (240px). Card grids use 3-4 columns. |

### Mobile Sidebar Drawer

```tsx
// packages/dashboard/src/components/MobileSidebar.tsx
<div className={cn(
  "fixed inset-0 z-50 transition-all duration-300",
  open ? "visible" : "invisible"
)}>
  {/* Backdrop */}
  <div
    className={cn("absolute inset-0 bg-black/50 transition-opacity", open ? "opacity-100" : "opacity-0")}
    onClick={onClose}
  />
  {/* Drawer */}
  <aside className={cn(
    "absolute left-0 top-0 bottom-0 w-60 bg-[#080B12] transition-transform duration-300",
    open ? "translate-x-0" : "-translate-x-full"
  )}>
    {/* Same sidebar content */}
  </aside>
</div>
```

---

## 13. Implementation Priority

| Phase | Work Item | Effort |
|---|---|---|
| P0 (Week 1) | Sidebar + TopBar + Layout shell | 2 days |
| P0 (Week 1) | Authentication (Login/Signup + Supabase) | 2 days |
| P1 (Week 1-2) | Projects page + ProjectCard | 1.5 days |
| P1 (Week 2) | API Keys page + permissions | 1.5 days |
| P2 (Week 2) | Usage page + charts | 2 days |
| P2 (Week 2-3) | Billing page + plan comparison | 1.5 days |
| P3 (Week 3) | Webhooks page + event log | 2 days |
| P3 (Week 3) | Settings page (all tabs) | 2 days |
| P4 (Week 3-4) | Responsive (mobile sidebar, breakpoints) | 1 day |
| P4 (Week 4) | Shared components polish, loading states | 1 day |

---

## 14. Data Layer

All dashboard pages use Supabase as the backend. Data fetching pattern:

```ts
// packages/dashboard/src/hooks/useProjects.ts
import useSWR from 'swr';
import { supabase } from '../lib/supabase';

export function useProjects() {
  return useSWR('projects', async () => {
    const { data, error } = await supabase
      .from('projects')
      .select('*, avatars(count)')
      .order('updated_at', { ascending: false });
    if (error) throw error;
    return data;
  });
}
```

Use `swr` (or `@tanstack/react-query`) for:
- Automatic revalidation on focus.
- Optimistic updates for mutations.
- Loading/error states.

### Database Tables (Supabase)

| Table | Key Fields |
|---|---|
| `organizations` | id, name, slug, plan, logo_url, primary_color |
| `projects` | id, org_id, name, description, domain |
| `api_keys` | id, org_id, name, key_hash, prefix, permissions, active |
| `avatars` | id, project_id, thumbnail_url, glb_url, metadata |
| `webhook_endpoints` | id, org_id, url, events, active, secret |
| `webhook_deliveries` | id, endpoint_id, event_type, status, http_code, timestamp |
| `invoices` | id, org_id, amount, status, stripe_id, pdf_url |
| `team_members` | id, org_id, user_id, role |

---

## 15. Accessibility

- All interactive elements have visible focus states: `focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-[#0A0E17]`.
- Data tables include proper `<thead>`, `<th scope="col">`, and `<td>` semantics.
- Sidebar navigation uses `<nav>` with `aria-label="Dashboard navigation"`.
- Modals trap focus and support Escape to close.
- Color is never the sole indicator of status (icons + text accompany color badges).
- All charts include an accessible text summary for screen readers.

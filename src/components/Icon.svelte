<script lang="ts">
  export let name: 'play' | 'pause' | 'settings' | 'sound' | 'mute' | 'music' | 'motion' | 'shake' | 'haptics' | 'restart' | 'home' | 'lock' | 'check' | 'flag' | 'next' | 'close' | 'help' | 'bolt' | 'trash';
  export let size = 20;
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if name === 'play'}
    <path d="m8 5 11 7-11 7Z" fill="currentColor" stroke="none" />
  {:else if name === 'pause'}
    <path d="M8 5v14M16 5v14" stroke-width="3" />
  {:else if name === 'settings'}
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.08A1.7 1.7 0 0 0 9 19.37a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.63 15a1.7 1.7 0 0 0-1.55-1.03H3v-4h.08A1.7 1.7 0 0 0 4.63 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.63a1.7 1.7 0 0 0 1-1.55V3h4v.08A1.7 1.7 0 0 0 15 4.63a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.37 9a1.7 1.7 0 0 0 1.55 1.03H21v4h-.08A1.7 1.7 0 0 0 19.37 15Z" />
  {:else if name === 'sound'}
    <path d="M11 5 6 9H3v6h3l5 4Z" /><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12" />
  {:else if name === 'mute'}
    <path d="M11 5 6 9H3v6h3l5 4Z" /><path d="m16 9 5 6m0-6-5 6" />
  {:else if name === 'music'}
    <path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" />
  {:else if name === 'motion'}
    <path d="M4 8h10M2 12h14M6 16h10" /><path d="m15 5 5 7-5 7" />
  {:else if name === 'shake'}
    <path d="M8 4H4v4m12-4h4v4M8 20H4v-4m12 4h4v-4" /><rect x="8" y="8" width="8" height="8" rx="1" />
  {:else if name === 'haptics'}
    <rect x="8" y="3" width="8" height="18" rx="2" /><path d="M4 8v8m16-8v8M1 10v4m22-4v4" />
  {:else if name === 'restart'}
    <path d="M3 11a9 9 0 1 1 2.64 6.36M3 4v7h7" />
  {:else if name === 'home'}
    <path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10M9 20v-6h6v6" />
  {:else if name === 'lock'}
    <rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
  {:else if name === 'check'}
    <path d="m5 12 4 4L19 6" stroke-width="2.4" />
  {:else if name === 'flag'}
    <path d="M5 22V3m0 1h12l-3 4 3 4H5" />
  {:else if name === 'next'}
    <path d="m9 5 7 7-7 7" />
  {:else if name === 'close'}
    <path d="m6 6 12 12M18 6 6 18" />
  {:else if name === 'help'}
    <circle cx="12" cy="12" r="9" /><path d="M9.7 9a2.4 2.4 0 0 1 4.65.8c0 1.7-2.35 2-2.35 3.7M12 17h.01" />
  {:else if name === 'bolt'}
    <path d="m13 2-9 12h7l-1 8 9-12h-7z" fill="currentColor" stroke="none" />
  {:else if name === 'trash'}
    <path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6" />
  {/if}
</svg>

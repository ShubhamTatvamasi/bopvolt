<script lang="ts">
  import Icon from './Icon.svelte';

  export let checked: boolean;
  export let label: string;
  export let description: string;
  export let icon: 'music' | 'sound' | 'motion' | 'shake' | 'haptics';
  export let onchange: (value: boolean) => void;
</script>

<button class="toggle" type="button" role="switch" aria-checked={checked} on:click={() => onchange(!checked)}>
  <span class="toggle-icon"><Icon name={icon} size={19} /></span>
  <span class="toggle-copy">
    <strong>{label}</strong>
    <small>{description}</small>
  </span>
  <span class:enabled={checked} class="switch" aria-hidden="true"><span></span></span>
</button>

<style>
  .toggle {
    display: grid;
    grid-template-columns: 38px 1fr auto;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 64px;
    padding: 10px 0;
    border: 0;
    border-bottom: 1px solid var(--line);
    color: var(--text);
    background: transparent;
    text-align: left;
    cursor: pointer;
    touch-action: manipulation;
  }

  .toggle:last-of-type { border-bottom: 0; }
  .toggle-icon { color: var(--muted); display: grid; place-items: center; }
  .toggle-copy { display: grid; gap: 3px; }
  strong { font-size: 14px; font-weight: 600; }
  small { color: var(--muted); font-size: 11px; line-height: 1.4; }

  .switch {
    width: 42px;
    height: 24px;
    padding: 3px;
    border: 1px solid #ffffff20;
    border-radius: 20px;
    background: #ffffff12;
    transition: background 160ms ease;
  }

  .switch span {
    display: block;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #a7a8b7;
    transition: transform 160ms ease, background 160ms ease;
  }

  .switch.enabled { background: var(--accent); border-color: var(--accent); }
  .switch.enabled span { transform: translateX(18px); background: #071510; }
  .toggle:hover .toggle-icon { color: var(--accent); }
  .toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 4px; border-radius: 4px; }

  @media (prefers-reduced-motion: reduce) {
    .switch, .switch span { transition: none; }
  }
</style>

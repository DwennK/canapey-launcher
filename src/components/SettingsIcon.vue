<script setup lang="ts">
import type { SettingsPage } from '../lib/settings-navigation';
import Icon from './Icon.vue';

defineProps<{ page: SettingsPage }>();
</script>

<template>
  <span class="rail-icon" aria-hidden="true">
    <svg v-if="page === 'display' || page === 'tv'" viewBox="0 0 24 24" fill="currentColor">
      <path fill-rule="evenodd" d="M3 3.5h18q2 0 2 2v11q0 2-2 2H3q-2 0-2-2v-11q0-2 2-2Zm0 2v10.2h18V5.5Z" />
      <path v-if="page === 'display'" d="M10 17h4l.7 3H17v1.4H7V20h2.3Z" />
      <rect v-else x="6" y="20" width="12" height="1.6" rx=".8" />
    </svg>
    <svg v-else-if="page === 'ambience'" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="12" r="5.6" />
      <path d="M12 1v2.5M12 20.5V23M1 12h2.5M20.5 12H23M4.2 4.2 6 6m12 12 1.8 1.8M4.2 19.8 6 18M18 6l1.8-1.8"
        stroke="currentColor" stroke-width="1.9" stroke-linecap="round" />
    </svg>
    <svg v-else-if="page === 'sound'" viewBox="0 0 24 24" fill="currentColor">
      <path d="M2 9h4l5-4.6q1.6-1.4 1.6.8v13.6q0 2.2-1.6.8L6 15H2q-1 0-1-1v-4q0-1 1-1Z" />
      <path d="M15.8 8.5a5.5 5.5 0 0 1 0 7m3-10a9.6 9.6 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </svg>
    <svg v-else-if="page === 'apps'" viewBox="0 0 24 24" fill="currentColor">
      <rect v-for="n in 4" :key="n" :x="n % 2 ? 2 : 13" :y="n <= 2 ? 2 : 13" width="9" height="9" rx="2.5" />
    </svg>
    <svg v-else-if="page === 'services'" viewBox="0 0 24 24" fill="currentColor">
      <path fill-rule="evenodd" d="M5 3h14q3 0 3 3v2q0 3-3 3H5q-3 0-3-3V6q0-3 3-3ZM5 13h14q3 0 3 3v2q0 3-3 3H5q-3 0-3-3v-2q0-3 3-3ZM6 5.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Zm0 10a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z" />
    </svg>
    <svg v-else-if="page === 'controls'" viewBox="0 0 24 24" fill="currentColor">
      <path fill-rule="evenodd" d="M6.3 5.2c2 0 3 .9 5.7.9s3.7-.9 5.7-.9c3.1 0 4.9 4.3 5.5 9.5.6 5.8-3.1 6-6.3 1.5H7.1C3.9 20.7.2 20.5.8 14.7c.6-5.2 2.4-9.5 5.5-9.5Zm-.9 3.4v1.9H3.5v1.7h1.9v1.9h1.7v-1.9H9v-1.7H7.1V8.6ZM16 9a1.22 1.22 0 1 0 .1 2.44A1.22 1.22 0 0 0 16 9Zm3 2.4a1.22 1.22 0 1 0 .1 2.44 1.22 1.22 0 0 0-.1-2.44Z" />
    </svg>
    <svg v-else-if="page === 'remote'" viewBox="0 0 24 24" fill="currentColor">
      <path fill-rule="evenodd" d="M9 1h6q2 0 2 2v18q0 2-2 2H9q-2 0-2-2V3q0-2 2-2ZM12 3a3.6 3.6 0 1 0 0 7.2A3.6 3.6 0 0 0 12 3Zm-2 9a1.1 1.1 0 1 0 0 2.2A1.1 1.1 0 0 0 10 12Zm4 0a1.1 1.1 0 1 0 0 2.2A1.1 1.1 0 0 0 14 12Zm-4 4a1.1 1.1 0 1 0 0 2.2A1.1 1.1 0 0 0 10 16Zm3 0h2v4h-2Z" />
      <circle cx="12" cy="6.6" r="2.35" />
    </svg>
    <Icon v-else :name="page === 'iphone' ? 'phone' : page === 'system' ? 'power' : page === 'updates' ? 'update' : 'info'" />
  </span>
</template>

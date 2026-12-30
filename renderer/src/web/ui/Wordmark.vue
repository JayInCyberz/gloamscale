<template>
  <span :class="$style.mark" class="font-poe-sc">
    <!-- the moon in front of the sun -->
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" :class="$style.sun" />
      <circle cx="13.6" cy="10.8" r="8.6" :class="$style.moon" /></svg
    >Gloamscale</span
  >
</template>

<style lang="postcss" module>
.mark {
  display: inline-flex;
  align-items: center;
  gap: 0.45em;
  letter-spacing: 0.02em;
  white-space: nowrap;
  @apply leading-none text-ember-400;

  svg {
    width: 1.15em;
    height: 1.15em;
  }
}
.sun {
  @apply fill-ember-500;
}
.moon {
  @apply fill-gray-900;
}
</style>

<template>
  <div>
    <div>
      {{ $t('page.buttontype') }}：
      <Button type="primary" class="mr-md">{{ $t('page.background') }}</Button>
      <Button class="mr-md">{{ $t('page.border') }}</Button>
      <span class="text-href">{{ $t('page.text') }}</span>
    </div>
    <div class="flex-start mt-md">
      <span class="mr-md">{{ $t('page.input') }}</span>
      <Input v-model="value"></Input>
    </div>
  </div>
</template>
<script>
export default {
  name: '',
  components: {},
  props: {item: Object, type: String, list: Array},
  data() {
    return {
      value: ''
    };
  }
};
</script>

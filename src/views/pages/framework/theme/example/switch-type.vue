<template>
  <div>
    <TsFormSwitch v-model="config.value" v-bind="config"></TsFormSwitch>
  </div>
</template>
<script>
import TsFormSwitch from '@/resources/plugins/TsForm/TsFormSwitch';
export default {
  name: '',
  components: {
    TsFormSwitch
  },
  props: {item: Object, type: String},
  data() {
    return {
      config: {
        value: 1,
        examplesType: 'switch',
        falseValue: 0,
        trueValue: 1,
        trueText: this.$t('page.isactived'),
        falseText: this.$t('page.ban')
      }
    };
  }
};
</script>

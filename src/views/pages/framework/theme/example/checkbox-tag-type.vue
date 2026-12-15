<template>
  <div>
    <div class="text-title mb-md">{{ $t('page.priority') }}</div>
    <TsFormCheckbox
      v-model="value"
      :dataList="dataList"
      className="block-span"
    ></TsFormCheckbox>
  </div>
</template>
<script>
export default {
  name: '',
  components: {
    TsFormCheckbox: () => import('@/resources/plugins/TsForm/TsFormCheckbox')
  },
  props: {item: Object, type: String},
  data() {
    return {
      dataList: [
        {
          text: 'p0',
          value: 'p0'
        },
        {
          text: 'p1',
          value: 'p1'
        },
        {
          text: 'p2',
          value: 'p2'
        }
      ],
      value: ['p0']
    };
  }
};
</script>

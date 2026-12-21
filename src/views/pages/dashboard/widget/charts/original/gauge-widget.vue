<template>
  <div ref="container"></div>
</template>
<script>
import { Gauge } from '@antv/g2plot';
import { WidgetBase } from '../widget-base.js';

export default {
  name: '',
  components: {},
  extends: WidgetBase,
  props: {
  },
  data() {
    return {
      plot: null,
      chartConfig: {
        autoFit: true,
        range: {
          color: ''
        },
        indicator: {
          pointer: {
            style: {
              stroke: '#D0D0D0'
            }
          },
          pin: {
            style: {
              stroke: '#D0D0D0'
            }
          }
        },
        statistic: {
          content: {
            style: {
              fontSize: '36px',
              lineHeight: '36px'
            }
          }
        }
      },
      color: this.getChartTheme('chart')
    };
  },
  beforeCreate() {},
  created() {},
  beforeMount() {},
  mounted() {
  },
  beforeUpdate() {},
  updated() {},
  activated() {},
  deactivated() {},
  beforeDestroy() {},
  destroyed() {},
  methods: {
    createRandomData() {
      this.data = [];
      this.data.push({'number': Math.random()});
    },
    createPlot() {
      if (this.plot) {
        this.plot.destroy();
        this.plot = null;
      }
      if (this.$refs.container) {
        this.plot = new Gauge(this.$refs.container, {
          ...this.chartConfig,
          percent: this.finalData
        });
        this.plot.render();
      }
    },
    // 刷新与首次绘制使用同一比例，图表未挂载时由首次绘制接收数据。
    changeData() {
      if (this.plot) this.plot.changeData(this.finalData);
    }
  },
  filter: {},
  computed: {
    finalData() {
      let number = 0;
      if (this.data && this.data.length > 0) {
        this.data.forEach(d => {
          number += d.number;
        });
      }
      return number;
    }
  },
  watch: {
  }
};
</script>
<style lang="less"></style>

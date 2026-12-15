<template>
  <TsContain>
    <template v-slot:topRight>
      <div class="action-group">
        <div class="action-item tsfont-rotate-right" @click="reset">{{ $t('page.revert') }}</div>
        <div class="action-item tsfont-save" @click="save">{{ $t('page.save') }}</div>
      </div>
    </template>
    <template v-slot:content>
      <Loading :loading-show="!isShow" type="fix"></Loading>
      <Row type="flex" class="radius-lg">
        <Col span="12" class="preview-light" :style="previewVariables(light)">
          <div class="colTitle">{{ $t('page.themelight') }}</div>
          <ThemeTypeList
            v-if="isShow"
            ref="light"
            :list="light"
            :type="'light'"
            class="padding"
          ></ThemeTypeList>
        </Col>
        <Col span="12" class="preview-dark" :style="previewVariables(dark)">
          <div class="colTitle">{{ $t('page.themedark') }}</div>
          <ThemeTypeList
            v-if="isShow"
            ref="dark"
            :list="dark"
            :type="'dark'"
            class="padding"
          ></ThemeTypeList>
        </Col>
      </Row>
    </template>
  </TsContain>
</template>
<script>
import { mutations } from './state.js';
import ThemeUtils from './themeUtils.js';
import ThemeTypeList from './components/theme-type-list.vue';
import themeConfig from './components/theme-config.js';

export default {
  name: '',
  components: {
    ThemeTypeList
  },
  props: {},
  data() {
    return {
      isShow: false,
      light: [],
      dark: [],
      temLight: [],
      temDark: [],
      btnLoading: false
    };
  },
  beforeCreate() {},
  created() {},
  beforeMount() {},
  mounted() {
    themeConfig.temLight = this.$utils.deepClone(themeConfig.light);
    themeConfig.temDark = this.$utils.deepClone(themeConfig.dark);
    this.getList();
  },
  beforeUpdate() {},
  updated() {},
  activated() {},
  deactivated() {},
  beforeDestroy() {},
  destroyed() {},
  methods: {
    // 只在当前栏覆盖皮肤变量，清空配置时回退到本栏默认值。
    previewVariables(list) {
      const variables = {};
      list.forEach(item => {
        if (item.type === 'common') {
          variables[item.param] = item.value || 'initial';
        }
      });
      return variables;
    },
    getTheme(config) {
      let json = {
        light: config.light,
        dark: config.dark
      };

      ThemeUtils.configTheme(json);
      ThemeUtils.activeTheme();
    },
    getValueList(baseList, list) {
      baseList.forEach(v => {
        let index = list.findIndex(j => j.param === v.param);
        if (index >= 0) {
          let newConfig = list[index];
          if (newConfig) {
            v.value = newConfig.value;
          }
        }
      });
      return baseList;
    },
    getList() {
      this.$api.framework.theme.getTheme().then(res => {
        if (res.Status == 'OK') {
          this.$nextTick(() => {
            if (res.themeConfig && !this.$utils.isEmptyObj(res.themeConfig)) {
              let config = res.themeConfig;
              let configLight = this.$utils.deepClone(themeConfig.light);
              let configDark = this.$utils.deepClone(themeConfig.dark);
              this.light = this.getValueList(configLight, config.light);
              this.dark = this.getValueList(configDark, config.dark);
              let newConfig = {
                light: this.light,
                dark: this.dark
              };
              this.getTheme(newConfig);
            } else {
              this.dark = this.$utils.deepClone(themeConfig.dark);
              this.light = this.$utils.deepClone(themeConfig.light);
              ThemeUtils.resetTheme();
              mutations.setLogo('');
            }
            this.isShow = true;
          });
        }
      });
    },
    reset() {
      this.preview('reset');
    },
    setProperty(list) {
      list.forEach(v => {
        if (v.type === 'common' && v.value) {
          document.body.style.setProperty(v.param, v.value); // 将变量存储到浏览器的方法里
        }
      });
    },
    delProperty(list) {
      list.forEach(v => {
        if (v.type === 'common') {
          document.body.style.setProperty(v.param, 'initial'); // 将变量存储到浏览器的方法进行清空
        }
      });
    },
    render() {
      if (localStorage.themeClass === 'theme-dark') {
        this.$nextTick(() => {
          this.setProperty(this.dark);
        });
      } else {
        this.$nextTick(() => {
          this.setProperty(this.light);
        });
      }
    },
    resetFile(list) {
      list.forEach(v => {
        if (v.type === 'input' || v.type === 'file') {
          v.value = '';
        }
      });
      return list;
    },
    preview(item) {
      if (item === 'preview') {
        this.render();
      } else {
        if (this.btnLoading) {
          return;
        }
        this.btnLoading = true;
        this.$api.framework.theme.saveTheme({}).then(res => {
          if (res.Status == 'OK') {
            this.light = this.$utils.deepClone(themeConfig.temLight);
            this.dark = this.$utils.deepClone(themeConfig.temDark);
            let list = this.light;
            if (localStorage.themeClass === 'theme-dark') {
              // 默认主题模式
              list = this.dark;
            }

            this.resetFile(this.light);
            this.resetFile(this.dark);
            themeConfig.light = this.$utils.deepClone(themeConfig.temLight);
            themeConfig.dark = this.$utils.deepClone(themeConfig.temDark);
            this.$forceUpdate();
            this.delProperty(list);
            ThemeUtils.resetTheme();
            mutations.setLogo('');
            this.updatedFavicon(themeConfig); 
            this.$Message.success(this.$t('message.executesuccess'));
          }
        }).finally(() => {
          this.btnLoading = false;
        });
      }
    },
    setList(list, oldList) {
      let newList = [];
      list.forEach(v => {
        if (v.type === 'file' && !v.value) {
          let config = oldList.find(t => v.param === t.param);
          v.value = config.value;
        }

        newList.push({ value: v.value, param: v.param, type: v.type });
      });
      return newList;
    },
    save() {
      if (this.btnLoading) {
        return;
      }
      this.btnLoading = true;
      let light = this.$utils.deepClone(this.light);
      let dark = this.$utils.deepClone(this.dark);
      let data = {
        config: {
          light: this.setList(light, themeConfig.temLight),
          dark: this.setList(dark, themeConfig.temDark)
        }
      };
      this.$api.framework.theme.saveTheme(data).then(res => {
        if (res.Status == 'OK') {
          this.getTheme(data.config);
          this.updatedFavicon(data.config); 
          this.$Message.success(this.$t('message.savesuccess'));
        }
      }).finally(() => {
        this.btnLoading = false;
      });
    },
    updatedFavicon(themeConfig) {
      //更新网站图标
      var url = '';
      var favicon = '';
      let temList = themeConfig.light;
      if (localStorage.themeClass === 'theme-dark') {
        // 默认主题模式
        temList = themeConfig.dark;
      }
      temList && temList instanceof Array && temList.forEach(v => {
        if (v.param === 'favicon') {
          if (v.value) {
            favicon = v.value;
          }
        }
      });
      if (favicon) {
        url = HOME + '/api/binary/image/download?id=' + favicon;
      } else {
        url = '/resource/img/common/tsfavicon.png';
      }
      var link = document.querySelector("link[rel*='icon']");
      link.href = url;
    }
  },
  filter: {},
  computed: {},
  watch: {}
};
</script>
<style lang="less" scoped>
@import (reference) '~@/resources/assets/css/theme.less';
@includeNavigationImages: false;

.preview-light {
  border-top-left-radius: inherit;
  border-bottom-left-radius: inherit;
  background-color: @default-op;
  ::v-deep {
    .lightSkin();
    color: @default-text;
  }
}
.preview-dark {
  border-top-right-radius: inherit;
  border-bottom-right-radius: inherit;
  background-color: @dark-op;
  ::v-deep {
    .darkSkin();
    color: @dark-text;
  }
}
.colTitle {
  text-align: center;
  height: 50px;
  line-height: 50px;
  font-size: 16px;
}
</style>

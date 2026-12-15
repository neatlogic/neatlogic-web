<template>
  <div>
    <div class="topnav">
      <div class="topnav-menu">
        <ul class="topnav-menu-module">
          <li v-for="module in moduleList" :key="module.moduleId">
            <a class="module-item text-action">{{ module.moduleName }}</a>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
<script>
export default {
  name: '',
  components: {},
  props: {item: Object, type: String, list: Array},
  computed: {
    // 使用当前用户可见的模块预览导航栏。
    moduleList() {
      return this.$store.state.topMenu.moduleList;
    }
  }
};
</script>
<style lang="less" scoped>
@import (reference) '~@/resources/assets/css/variable.less';
.topnav {
  // 避免沿用页面导航的绝对定位，使弹层按示例的实际大小布局。
  position: relative;
  width: 680px;
  max-width: 44vw;
  overflow-x: auto;
  overflow-y: hidden;
}
.topnav .module-item:hover {
  background: var(--top-active);
}
.topnav-menu-module {
  height: @top-height;
  background-color: transparent;
  cursor: pointer;
  display: flex;
  justify-content: center;
  align-items: center;
  .module-item {
    height: @top-height;
    line-height: @top-height;
    padding: 0 @space-sm;
    min-width: 60px;
    text-align: center;
    position: relative;
    transition: all 0.2s ease-in-out;
  }
  li {
    a {
      display: inline-block;
      padding: 0 10px;
      height: 50px;
      line-height: 50px;
      min-width: 60px;
      text-align: center;
      position: relative;
      transition: all 0.2s ease-in-out;
    }
  }
}
</style>

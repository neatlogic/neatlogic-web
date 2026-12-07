<template>
  <div v-if="loading" class="text-grey" role="status">{{ $t('page.loading') }}</div>
  <div v-else-if="!loaded">
    <Button @click="loadSettings">{{ $t('page.retry') }}</Button>
  </div>
  <div v-else>
    <div class="module-settings bg-op border-base radius-sm padding-md" :aria-busy="saving">
      <div class="module-mode">
        <span>{{ $t('term.framework.personalization.settingmode') }}</span>
        <TsFormRadio
          :value="isCustom ? 'custom' : 'global'"
          :dataList="settingsModes"
          :isChangeWrite="false"
          :disabled="saving"
          @on-change="changeCustomMode"
        />
      </div>
    </div>
    <div v-if="isCustom" class="module-picker">
      <div class="module-heading">{{ $t('term.framework.personalization.openonlogin') }}</div>
      <TsFormRadio
        class="module-list"
        :value="defaultModule"
        :dataList="currentModuleList"
        :disabled="saving"
        :isChangeWrite="false"
        :aria-label="$t('term.framework.personalization.openonlogin')"
        valueName="moduleId"
        textName="moduleName"
        descName=""
        allowToggle
        @on-change="changeDefaultModule"
      >
        <template v-slot:label="{ node: module }">
          <span class="module-card" :class="module.isDefault ? 'module-card-selected' : 'bg-op'">
            <span class="module-icon" :style="getModuleBackgroundStyle(module.moduleId)" aria-hidden="true"></span>
            <span class="module-name overflow" :title="$t(module.moduleName)">{{ $t(module.moduleName) }}</span>
            <i v-if="module.isDefault" class="module-check tsfont-check" aria-hidden="true"></i>
          </span>
        </template>
      </TsFormRadio>
    </div>
    <TsTable
      v-if="isCustom"
      class="module-homepages"
      :loading="saving"
      :theadList="theadList"
      :tbodyList="currentModuleList"
    >
      <template v-slot:moduleName="{ row }">{{ $t(row.moduleName) }}</template>
      <template v-slot:defaultPage="{ row: module }">
        <TsFormSelect
          :value="module.defaultPage"
          :dataList="module.homepageGroups"
          :placeholder="$t('page.default')"
          :disabled="saving"
          :isChangeWrite="false"
          :aria-label="$t('term.framework.personalization.modulehomepage') + ' · ' + $t(module.moduleName)"
          class="menu-select"
          mode="group"
          transfer
          @on-change="changeModuleDefaultPage(module, $event || '')"
        >
          <template v-slot:option="{ item }">
            <span :class="item.icon">{{ item.text }}</span>
          </template>
        </TsFormSelect>
      </template>
    </TsTable>
  </div>
</template>

<script>
import imageThemeMixins from '@/resources/mixins/imageThemeMixins.js';

const settingType = 'defaultModulePage';

export default {
  name: 'DefaultpageManage',
  components: {
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue'),
    TsFormRadio: () => import('@/resources/plugins/TsForm/TsFormRadio.vue'),
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect.vue')
  },
  mixins: [imageThemeMixins],
  data() {
    return {
      isCustom: false,
      loaded: false,
      loading: false,
      saving: false,
      settings: [],
      extraMenuList: []
    };
  },
  created() {
    this.loadSettings();
    this.$store.dispatch('updateMenu');
    this.getExtraMenuItemList();
  },
  methods: {
    // 加载已保存的配置，兼容读取时返回的 moduleId 与以往保存的 group。
    async loadSettings() {
      if (this.loading) {
        return;
      }
      this.loading = true;
      try {
        const res = await this.$api.framework.user.getUserSetting({ type: settingType });
        if (res?.Status === 'OK') {
          this.isCustom = !this.$utils.isEmpty(res.Return);
          this.settings = (res.Return?.data?.defaultModulePageList || []).map(item => ({
            group: item.group || item.moduleId,
            isDefault: Number(item.isDefault) || 0,
            defaultPage: item.defaultPage || ''
          }));
          this.loaded = true;
        }
      } catch (error) {
        // 请求层负责提示，保留重试入口。
      } finally {
        this.loading = false;
      }
    },
    // 额外菜单与模块内菜单一起作为候选首页。
    async getExtraMenuItemList() {
      try {
        const res = await this.$api.framework.extramenu.listExtarmenuItem({ openType: 'iframe', type: 1 });
        this.extraMenuList = res?.Return || [];
      } catch (error) {
        // 请求层负责提示，模块内菜单仍可用。
      }
    },
    // 复用 TsFormSelect 分组，保留模块菜单与额外菜单的原有顺序和图标。
    getHomepageGroups(module) {
      const groups = (module.menuGroupList || []).map((group, index) => ({
        value: index,
        text: this.$t(group.menuTypeName),
        children: (group.menuList || []).filter(menu => !menu.istitle).map(menu => ({
          value: menu.path,
          text: this.$t(menu.name),
          icon: menu.icon
        }))
      }));
      if (this.extraMenuList.length) {
        groups.push({
          value: 'extra',
          text: this.$t('term.framework.extramenu'),
          children: this.extraMenuList.map(menu => ({
            value: '/extramenu-detail?id=' + menu.id,
            text: this.$t(menu.name),
            icon: 'tsfont-bind'
          }))
        });
      }
      return groups;
    },
    // 切回全局时沿用原接口删除个人设置。
    changeCustomMode(mode) {
      const isCustom = mode === 'custom';
      if (isCustom !== this.isCustom) {
        return this.saveSettings(isCustom, []);
      }
    },
    // 再次点击当前默认模块可以取消选择。
    changeDefaultModule(module) {
      return this.saveSettings(true, this.currentModuleList.map(({moduleId, defaultPage}) => ({
        group: moduleId,
        isDefault: Number(moduleId === module),
        defaultPage
      })), true);
    },
    // 更改某个模块的首页时保留登录模块及其他首页。
    changeModuleDefaultPage(selected, path) {
      if (path !== selected.defaultPage) {
        return this.saveSettings(true, this.currentModuleList.map(({moduleId, isDefault, defaultPage}) => ({
          group: moduleId,
          isDefault,
          defaultPage: moduleId === selected.moduleId ? path : defaultPage
        })));
      }
    },
    // 写入完整偏好时串行提交，失败则恢复保存前的选择。
    async saveSettings(isCustom, settings, selectingModule = false) {
      if (this.saving) {
        return;
      }
      const previousSettings = this.settings;
      const previousMode = this.isCustom;
      const visibleGroups = new Set(this.currentModuleList.map(module => module.moduleId));
      const hiddenSettings = previousSettings.filter(item => !visibleGroups.has(item.group))
        .map(item => selectingModule ? { ...item, isDefault: 0 } : item);
      const nextSettings = isCustom && previousMode ? [...settings, ...hiddenSettings] : settings;
      this.saving = true;
      this.isCustom = isCustom;
      this.settings = nextSettings;
      let saved = false;
      try {
        const api = this.$api.framework.user;
        const res = isCustom
          ? await api.saveUserSetting({ type: settingType, defaultModulePageList: nextSettings })
          : await api.deleteUserSetting({ type: settingType });
        saved = res?.Status === 'OK';
        if (saved) {
          this.$Message.success(this.$t('message.updatesuccess'));
        } else {
          this.$Message.error(this.$t('message.savefailed'));
        }
      } catch (error) {
        // 请求层已提示异常，恢复已保存值。
      } finally {
        if (!saved) {
          this.settings = previousSettings;
          this.isCustom = previousMode;
        }
        this.saving = false;
      }
    }
  },
  computed: {
    // 可选模块由菜单权限决定，配置单独保存以免菜单刷新覆盖正在编辑的值。
    currentModuleList() {
      return this.$store.state.topMenu.moduleList.map(module => {
        const setting = this.settings.find(item => item.group === module.moduleId);
        return {
          ...module,
          isDefault: setting?.isDefault || 0,
          defaultPage: setting?.defaultPage || '',
          homepageGroups: this.getHomepageGroups(module)
        };
      });
    },
    // 读取当前单选值，已选项再次点击时由 TsFormRadio 清空。
    defaultModule() {
      return this.currentModuleList.find(module => module.isDefault)?.moduleId || '';
    },
    // 全局与自定义模式支持随界面语言切换。
    settingsModes() {
      return [
        { value: 'global', text: this.$t('term.framework.personalization.useglobalsettings') },
        { value: 'custom', text: this.$t('page.custom') }
      ];
    },
    // 模块首页与登录模块分别设置。
    theadList() {
      return [
        { title: this.$t('page.module'), key: 'moduleName', width: 180 },
        { title: this.$t('term.framework.personalization.modulehomepage'), key: 'defaultPage' }
      ];
    }
  }
};
</script>

<style lang="less" scoped>
@import (reference) '~@/resources/assets/css/variable.less';

.module-mode {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 24px;
}

.module-heading {
  margin: 16px 0 8px;
}

.module-list {
  padding-inline-end: 8px;

  ::v-deep .ivu-radio-group {
    display: grid;
    grid-template-columns: repeat(auto-fill, min(128px, 100%));
    gap: 16px;
  }

  ::v-deep .ivu-radio-wrapper {
    position: relative;
    border: 1px solid var(--border-color, @border-color-base);
    border-radius: 2px;
    margin: 0;
    white-space: normal;
    transition: box-shadow 0.2s ease-out;

    &:hover:not(.ivu-radio-wrapper-disabled) {
      box-shadow: 0 5px 10px @default-boxshadow-bolck;
    }

    .ivu-radio {
      position: absolute;
      opacity: 0;
    }

    // 让单选组件的文案容器填满卡片，避免行内布局额外占用一行。
    > span:not(.ivu-radio) {
      display: block;
      margin: 0;
    }

    &:has(input:focus-visible) {
      outline: 2px solid var(--primary-color, @default-primary-color);
    }
  }
}

.module-card {
  height: 82px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 4px;

  &.module-card-selected {
    background-color: var(--primary-grey, @default-primary-grey);
  }
}

.module-icon {
  flex: 0 0 44px;
  width: 40px;
  background: center / auto 44px no-repeat;
}

.module-name {
  max-width: 100%;
}

.module-check {
  position: absolute;
  z-index: 1;
  top: -10px;
  right: -8px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  text-align: center;
  font-size: 16px;
  line-height: 24px;
  pointer-events: none;
  color: @white;
  background: var(--primary-color, @default-primary-color);
}

.module-homepages {
  margin-top: 16px;
}

.menu-select {
  max-width: 320px;
}
</style>

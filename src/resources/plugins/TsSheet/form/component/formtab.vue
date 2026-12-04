<template>
  <div>
    <Tabs
      v-if="tabList.length > 0"
      :value="currentTab"
      :name="formItem.uuid"
      :type="config.type"
      :animated="false"
      @on-click="(name)=>{changeTab(name);}"
    >
      <TabPane
        v-for="(tab, tindex) in tabList"
        :key="tindex"
        :label="!$utils.isEmpty(getValidErrorList(tab))?renderTabLabel(tab.text, getValidErrorList(tab)):renderTabLabelValueTip(tab)"
        :name="tab.value"
        :tab="formItem.uuid"
      >
        <div
          @drop.stop="
            event => {
              dropFormItem(event, tab);
            }
          "
        >
          <div v-if="tabComponentRows[tab.value].rows.length > 0" :class="{ 'bg-op': config.type === 'card' }">
            <div v-for="row in tabComponentRows[tab.value].rows" v-show="row.visible" :key="row.component.uuid">
              <ChildFormItem
                :ref="'childFormItem_' + row.component.uuid + '##' + tab.value "
                class="padding-xs"
                :formItem="row.component"
                :formData="formData"
                :formItemList="formItemList"
                :formDataForWatch="formDataForWatch"
                :mode="mode"
                :disabled="disabled || tab.isDisabled"
                :readonly="readonly || tab.isReadOnly"
                :isClearSpecifiedAttr="isClearSpecifiedAttr"
                :externalData="externalData"
                :extendConfigList="extendConfigList"
                :needLabel="config.isShowComponentNameInTab"
                :disabledDelete="formItem.hasOwnProperty('inherit')"
                @resize="$emit('resize')"
                @emit="
                  val => {
                    $emit('emit', val);
                  }
                "
                @select="
                  val => {
                    $emit('select', val);
                  }
                "
                @remove="
                  item => {
                    removeFormItem(tab.value, item);
                  }
                "
              ></ChildFormItem>
              <Divider v-if="row.visible && row !== tabComponentRows[tab.value].lastVisibleRow" style="margin:10px 0px"></Divider>
            </div>
          </div>
          <div v-else class="text-grey padding-sm" :class="{ 'bg-op': config.type === 'card' }">{{ $t('term.framework.dragformcomp') }}</div>
        </div>
      </TabPane>
    </Tabs>
    <div v-else-if="mode === 'edit' || mode === 'editSubform'" class="text-grey">{{ $t('form.placeholder.pleaseadd',{'target':$t('page.tab')}) }}</div>
    <FormItemKeyDialog v-if="isShowFormItemKeyDialog" :formItemList="formItemList" @close="closeFormItemKeyDialog"></FormItemKeyDialog>
  </div>
</template>
<script>
import base from './base.vue';
import validmixin from './common/validate-mixin.js';
import conditionMixin from '@/resources/plugins/TsSheet/form/conditionexpression/condition-mixin.js';

export default {
  name: '',
  components: { 
    ChildFormItem: () => import('@/resources/plugins/TsSheet/child-form-item.vue'),
    FormItemKeyDialog: () => import('@/resources/plugins/TsSheet/form-item-key-dialog.vue')
  },
  extends: base,
  mixins: [validmixin, conditionMixin],
  props: {},
  data() {
    return {
      initFormData: this.$utils.deepClone(this.formData),
      tabReaction: {},
      currentTab: null,
      isFirst: true,
      validateErrorList: [], // 验证错误列表
      tabValue: {}, //tab下对应值
      isShowFormItemKeyDialog: false,
      currentTabObj: {},
      currentEventItem: null //当前单元格获取的新组件
    };
  },
  beforeCreate() {},
  created() {
    if (this.isClearSpecifiedAttr) {
      this.clearCurrSpecificAttr();
    }
  },
  beforeMount() {},
  mounted() {},
  beforeUpdate() {},
  updated() {},
  activated() {},
  deactivated() {},
  beforeDestroy() {},
  destroyed() {},
  methods: {
    dropFormItem(event, tab) {
      if (this.mode === 'edit' || this.mode === 'editSubform') {
        if (this.formItem.hasOwnProperty('inherit')) {
          return false;
        }
        const item = JSON.parse(event.dataTransfer.getData('item'));
        if (item && item.isHideComponent) {
          this.$emit('dropHideComponent', event);
          return false;
        }
        if (tab && item) {
          if (!tab.component) {
            this.$set(tab, 'component', []);
          }
          if (this.addComponent(item)) {
            if (item.notUniqueKey) {
              item.uuid = this.$utils.setUuid();
              this.formItem.component.push(item);
              tab.component.push(item.uuid);
            } else {
              this.currentTabObj = tab;
              this.currentEventItem = item;
              this.isShowFormItemKeyDialog = true;
            }
          }
        }
      }
    },
    removeFormItem(tabName, item) {
      if (tabName && this.tabList.length > 0) {
        const tab = this.config.tabList.find(d => d.value === tabName);
        if (tab && tab.component && tab.component.length > 0) {
          const index = tab.component.findIndex(d => d === item.uuid);
          if (index > -1) {
            tab.component.splice(index, 1);
            this.removeComponent(item.uuid);
          }
        }
      }
    },
    async validData() {
      const errorList = [];
      this.validateErrorList = [];
      if (this.$refs) {
        for (let name in this.$refs) {
          if (this.$refs[name]) {
            let formitem = this.$refs[name];
            if (this.$refs[name] instanceof Array) {
              formitem = this.$refs[name][0];
            } else {
              formitem = this.$refs[name];
            }
            if (formitem) {
              const err = await formitem.validData();
              if (err && err.length > 0) {
                errorList.push(...err);
              
                // 获取tab的name
                const refParts = name.split('##');
                if (refParts.length !== 2) continue;
                const tabValue = refParts[1];
                // 验证错误列表
                this.validateErrorList.push(
                  {
                    tab: tabValue,
                    errorList: this.$utils.mapArray(err, 'error')
                  }
                );
              }
            }
          }
        }
      }
      return errorList;
    },
    changeTab(name) {
      this.currentTab = name;
      this.$emit('resize');
    },
    validConfig() {
      const errorList = [];
      if (this.$refs) {
        for (let name in this.$refs) {
          if (this.$refs[name]) {
            let formitem = this.$refs[name];
            if (this.$refs[name] instanceof Array) {
              formitem = this.$refs[name][0];
            } else {
              formitem = this.$refs[name];
            }
            if (formitem) {
              const err = formitem.validConfig();
              if (err && err.length > 0) {
                errorList.push(...err);
              }
            }
          }
        }
      }
      return errorList;
    },
    updatetabList(newVal, oldVal) {
      if (this.isClearSpecifiedAttr) { // 如果是特定表单，则不处理
        return;
      }
      //tab内联动规则改变
      this.config.tabList.forEach(item => {
        for (let action in item.reaction) {
          const reaction = item.reaction[action];
          if (reaction && !this.$utils.isEmpty(reaction)) {
            this.tabReaction = reaction;
            const result = this.executeReaction(reaction, newVal, oldVal);
            if (action === 'hide') {
              if (result) {
                this.clearHiddenTabTableValues(item, newVal, oldVal);
                this.hideFormItem(item);
              } else {
                this.showFormItem(item);
              }
            } else if (action === 'display') {
              if (result) {
                this.showFormItem(item);
              } else {
                this.clearHiddenTabTableValues(item, newVal, oldVal);
                this.hideFormItem(item);
              }
            } else if (action === 'readonly') {
              if (result) {
                this.$set(item, 'isReadOnly', true);
              } else {
                this.$set(item, 'isReadOnly', false);
              }
            } else if (action === 'disable') {
              if (result) {
                this.$set(item, 'isDisabled', true);
              } else {
                this.$set(item, 'isDisabled', false);
              }
            }
            this.tabReaction = null;
          }
        }
      });
    },
    // 选项卡隐藏时会卸载子组件，其清空监听可能来不及执行，需在隐藏前补执行表格的清空规则。
    clearHiddenTabTableValues(tab, newVal, oldVal) {
      // 首次加载只回显已有数据，避免初始隐藏的选项卡丢失已保存的值。
      if (this.isFirst) return;
      const previousReaction = this.tabReaction;
      const visit = component => {
        const clearValue = component.reaction && component.reaction.clearValue;
        // 只处理已配置清空规则且当前有值的表格，不因隐藏而直接删除其他字段的数据。
        if (component.handler === 'formtableinputer' && !this.$utils.isEmpty(clearValue) && !this.$utils.isEmpty(this.formData[component.uuid])) {
          const rules = Array.isArray(clearValue) ? clearValue : [clearValue];
          const shouldClear = rules.some(rule => {
            const conditions = (rule.conditionGroupList || []).flatMap(group => group.conditionList || []);
            // 无关字段变化时不重复清空；带 # 的字段标识取其所属组件的值进行比较。
            const changed = conditions.some(condition => {
              const uuid = condition.formItemUuid.split('#')[0];
              return !this.$utils.isSame((newVal || {})[uuid], (oldVal || {})[uuid]);
            });
            if (!changed) return false;
            // conditionData 从 tabReaction 中读取条件，临时切换到当前表格的清空规则。
            this.tabReaction = rule;
            return this.executeReaction(rule, newVal, oldVal);
          });
          if (shouldClear) {
            this.$set(this.formData, component.uuid, null);
          }
        }
        // 表格可能放在折叠面板、嵌套选项卡等容器内，继续检查容器中的组件。
        (component.component || []).forEach(visit);
      };
      try {
        // 只遍历当前要隐藏的选项卡，保留其他选项卡的数据。
        (this.formItem.component || []).forEach(component => {
          if ((tab.component || []).includes(component.uuid)) visit(component);
        });
      } finally {
        // 恢复选项卡自身的联动上下文，避免影响后续隐藏、只读等规则的判断。
        this.tabReaction = previousReaction;
      }
    },
    hideFormItem(item) {
      this.$set(item, 'isHide', true);
    },
    showFormItem(item) {
      this.$set(item, 'isHide', false);
    },
    clearCurrSpecificAttr() {
      //清除tab隐藏显示规则，用于工单修改表单
      if (this.config.tabList) {
        this.config.tabList.forEach(item => {
          item.reaction = {};
          item.isHide = false;
        });
      }
    },
    updatedTabValue() {
      //tab内数据存在值提示，则更新tabValue
      let tabValue = {};
      if (!this.$utils.isEmpty(this.initFormData) && this.config.tabList && this.config.tabList.length > 0) {
        this.config.tabList.forEach(tab => {
          if (tab.value !== '' && tab.text !== '') {
            tabValue[tab.value] = {};
            const component = tab.component;
            if (!this.$utils.isEmpty(component)) {
              component.forEach(uuid => {
                if (!this.$utils.isEmpty(this.initFormData[uuid])) {
                  tabValue[tab.value][uuid] = this.initFormData[uuid];
                }
              });
            }
          }
        });
      }
      if (!this.$utils.isSame(tabValue, this.tabValue)) {
        this.tabValue = this.$utils.deepClone(tabValue);
      }
    },
    closeFormItemKeyDialog(key) {
      if (key) {
        this.currentEventItem.key = key;
        this.currentEventItem.uuid = this.$md5(key);
        this.formItem.component.push(this.currentEventItem);
        this.currentTabObj.component.push(this.currentEventItem.uuid);
      }
      this.isShowFormItemKeyDialog = false;
    }
  },
  filter: {},
  computed: {
    tabList() {
      let list = [];
      if (this.config.tabList && this.config.tabList.length > 0) {
        this.config.tabList.forEach(tab => {
          if (tab.value !== '' && tab.text !== '') {
            if (this.mode != 'edit' && this.mode != 'editSubform') {
              if (!tab.isHide) {
                list.push(tab);
              }
            } else {
              list.push(tab);
            }
          }
        });
      }
      let findTab = list.find(t => t.value === this.currentTab);
      if (!findTab && !this.$utils.isEmpty(list)) {
        this.currentTab = list[0].value;
      }
      return list;
    },
    // 保留隐藏行的组件实例，使表单值变化时仍能重新执行联动。
    tabComponentRows() {
      const isReadMode = this.mode === 'read' || this.mode === 'readSubform';
      const components = this.formItem.component || [];
      return Object.fromEntries(this.tabList.map(tab => {
        const componentIds = tab.component || [];
        const rows = components.filter(component => componentIds.includes(component.uuid)).map(component => ({
          component,
          visible: !isReadMode || !(component.config?.isHide || component.override_config?.isHide)
        }));
        const visibleRows = rows.filter(row => row.visible);
        return [tab.value, { rows, lastVisibleRow: visibleRows[visibleRows.length - 1] }];
      }));
    },
    conditionData() { //tab内规则用到的条件
      return uuid => {
        const conditionData = {};
        if (this.tabReaction) {
          const reaction = this.tabReaction;
          if (reaction && !this.$utils.isEmpty(reaction) && reaction.conditionGroupList) {
            reaction.conditionGroupList.forEach(cg => {
              if (cg.conditionList) {
                cg.conditionList.forEach(c => {
                  conditionData[c.uuid] = c;
                });
              }
            });
          }
        }
        return conditionData[uuid];
      };
    },
    getValidErrorList() {
      return (tab) => {
        let errorList = [];
        // 获取tab内规则的错误
        if (!this.$utils.isEmpty(this.validateErrorList) && tab.value) {
          this.validateErrorList.forEach(i => {
            if (i.tab === tab.value) {
              errorList.push(...i.errorList);
            }
          });
        }
        return errorList;
      };
    },
    renderTabLabel() { 
      //渲染tab的label
      return function(label, errorList) {
        return (h) => {
          return h('div', [
            h('span', label),
            h('Poptip', {
              props: {
                trigger: 'hover',
                title: this.$t('page.exception'),
                width: '350',
                transfer: true,
                'word-wrap': true,
                disabled: !errorList.length
              }
            },
            [
              h('span', {
                class: 'tsfont-warning-s pr-xs text-error'
              }),
              h(
                'div',
                {
                  slot: 'content'
                },
                [h('ul', errorList.map(i => h('li', i)))]
              )
            ]
            )
          ]);
        };
      };
    },
    renderTabLabelValueTip() {
      //tab下面存在value的提示
      return function(tab) {
        return (h) => {
          return h('div', [
            h('span', tab.text),
            h('span', {
              class: !this.$utils.isEmpty(this.tabValue[tab.value]) ? 'tsfont-dot text-href' : '',
              attrs: {
                title: this.$t('page.includesdata')
              }
            })
          ]);
        };
      };
    }
  },
  watch: {
    formDataForWatch: {
      handler(val) {
        if (this.mode != 'edit' && this.mode != 'editSubform') {
          if (this.isFirst || !this.$utils.isSame(val, this.initFormData)) {
            this.updatetabList(val, this.initFormData);
            this.initFormData = this.$utils.deepClone(val);
            this.isFirst = false;
            this.updatedTabValue();
          }
        }
      },
      deep: true,
      immediate: true
    }
  }
};
</script>
<style lang="less" scoped></style>

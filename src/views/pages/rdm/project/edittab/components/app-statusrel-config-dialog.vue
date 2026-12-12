<template>
  <TsDialog v-bind="dialogConfig" @on-close="close">
    <template v-slot>
      <div>
        <TsFormItem
          v-if="!templateConfig"
          :label="$t('page.auth')"
          labelPosition="top"
          :tooltip="$t('term.rdm.nosetnolimit')"
        >
          <UserSelect
            :value="authIdList"
            :multiple="true"
            :transfer="true"
            :extendCondition="{ projectId: projectId }"
            :groupList="['rdm.project']"
            @on-change="
              (val, item) => {
                $set(config, 'authList', item);
              }
            "
          ></UserSelect>
        </TsFormItem>
        <TsFormItem
          v-if="!templateConfig"
          :label="$t('term.process.dealwithuser')"
          labelPosition="top"
          :tooltip="$t('term.rdm.statusreluser')"
        >
          <UserSelect
            :value="userIdList"
            :multiple="true"
            :transfer="true"
            :extendCondition="{ projectId: projectId }"
            :groupList="['rdm.project']"
            @on-change="
              (val, item) => {
                $set(config, 'userList', item);
              }
            "
          ></UserSelect>
        </TsFormItem>
        <TsFormItem :label="$t('term.rdm.attributesetting')" labelPosition="top">
          <div>
            <div>
              <span class="cursor tsfont-plus text-href" @click="addRequiredAttr()">{{ $t('term.rdm.requiredattribute') }}</span>
            </div>
            <div>
              <TsTable v-if="config.requiredAttrList && config.requiredAttrList.length > 0" :theadList="theadList" :tbodyList="config.requiredAttrList">
                <template v-slot:attr="{ row }">
                  <TsFormSelect
                    :value="row[referenceKey]"
                    :isChangeWrite="false"
                    :dataList="availableAttrs(row)"
                    transfer
                    :valueName="attrKey"
                    textName="label"
                    border="border"
                    @on-change="
                      val => {
                        selectAttr(row, val);
                      }
                    "
                  ></TsFormSelect>
                </template>
                <template v-slot:defaultvalue="{ row }">
                  <div>
                    <AttrHandler
                      v-if="canSetDefault(row)"
                      :key="row[referenceKey]"
                      :value="row.defaultValue"
                      :projectId="projectId"
                      :attrConfig="getAttr(row)"
                      @setValue="
                        val => {
                          $set(row, 'defaultValue', val);
                        }
                      "
                    ></AttrHandler>
                    <span v-else-if="getAttr(row)" class="text-grey">{{ $t('term.rdm.configureinproject') }}</span>
                    <span v-else class="text-grey">{{ $t('form.placeholder.pleaseselect', { target: $t('page.attribute') }) }}</span>
                  </div>
                </template>
                <template v-slot:action="{ index }">
                  <div class="tstable-action">
                    <ul class="tstable-action-ul">
                      <li class="tsfont-trash-o" @click="config.requiredAttrList.splice(index, 1)">{{ $t('page.delete') }}</li>
                    </ul>
                  </div>
                </template>
              </TsTable>
            </div>
          </div>
        </TsFormItem>
      </div>
    </template>
    <template v-slot:footer>
      <Button @click="close()">{{ $t('page.cancel') }}</Button>
      <Button type="primary" :loading="loading" @click="save()">{{ $t('page.confirm') }}</Button>
    </template>
  </TsDialog>
</template>
<script>
export default {
  name: '',
  components: {
    AttrHandler: () => import('@/views/pages/rdm/project/attr-handler/attr-handler.vue'),
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect'),
    TsFormItem: () => import('@/resources/plugins/TsForm/TsFormItem'),
    UserSelect: () => import('@/resources/components/UserSelect/UserSelect.vue'),
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue')
  },
  props: {
    projectId: { type: Number },
    statusrel: { type: Object, required: true },
    fromLabel: { type: String },
    toLabel: { type: String },
    templateConfig: { type: Object }
  },
  data() {
    return {
      loading: !this.templateConfig,
      attrList: [],
      attrKey: this.templateConfig ? 'name' : 'id',
      referenceKey: this.templateConfig ? 'attrName' : 'attrId',
      config: this.$utils.deepClone(this.statusrel.config || {}),
      dialogConfig: {
        title: (this.fromLabel || this.$t('page.nostatus')) + ' -> ' + this.toLabel,
        type: 'modal',
        maskClose: false,
        isShow: true,
        width: 'medium'
      },
      theadList: [
        {
          key: 'attr',
          title: this.$t('page.attribute'),
          width: 300
        },
        {
          key: 'defaultvalue',
          title: this.$t('page.defaultvalue')
        },
        {
          key: 'action'
        }
      ]
    };
  },
  // 模板只能使用本应用已启用的草稿属性，不能读取来源项目的数据。
  async created() {
    if (!this.config.requiredAttrList) {
      this.$set(this.config, 'requiredAttrList', []);
    }
    if (this.templateConfig) {
      this.attrList = this.templateConfig.attrList.filter(attr => Number(attr.isActive) === 1);
      this.$delete(this.config, 'authList');
      this.$delete(this.config, 'userList');
    } else {
      const res = await this.$api.rdm.app.getAppById(this.statusrel.appId);
      this.attrList = res.Return.attrList || [];
      this.loading = false;
    }
  },
  methods: {
    // 按模板唯一标识或项目属性 ID 查找当前属性。
    getAttr(row) {
      return this.attrList.find(attr => attr[this.attrKey] === row[this.referenceKey]);
    },
    // 具体人员、项目内部对象和附件仅在项目中设置默认值。
    canSetDefault(row) {
      const attr = this.getAttr(row);
      return !!attr && (!this.templateConfig || !['user', 'worker', 'file', 'catalog', 'iteration'].includes(attr.type));
    },
    // 更换属性时丢弃旧属性的默认值，避免不同类型之间误用。
    selectAttr(row, key) {
      if (row[this.referenceKey] === key) {
        return;
      }
      this.$set(row, this.referenceKey, key);
      this.$delete(row, 'defaultValue');
      const attr = this.getAttr(row);
      this.$set(row, 'attrName', attr?.name);
      this.$set(row, 'attrLabel', attr?.label);
    },
    // 同一流转中每个必填属性只能选择一次。
    availableAttrs(row) {
      return this.attrList.filter(attr => !this.config.requiredAttrList.some(other => other !== row && other[this.referenceKey] === attr[this.attrKey]));
    },
    // 仅在弹窗草稿内新增一行。
    addRequiredAttr() {
      this.config.requiredAttrList.push({ [this.referenceKey]: null });
    },
    // 保存时重新读取属性名称，模板不保留原项目 ID 和专属默认值。
    async save() {
      if (this.loading) {
        return;
      }
      for (const row of this.config.requiredAttrList) {
        const attr = this.getAttr(row);
        if (!attr) {
          this.$Message.error(this.$t('form.placeholder.pleaseselect', { target: this.$t('page.attribute') }));
          return;
        }
        if (this.config.requiredAttrList.some(other => other !== row && other[this.referenceKey] === row[this.referenceKey])) {
          this.$Message.error(this.$t('message.cannotrepeat', { target: this.$t('term.rdm.requiredattribute') }));
          return;
        }
        row.attrName = attr.name;
        row.attrLabel = attr.label;
        if (this.templateConfig) {
          this.$delete(row, 'attrId');
          if (!this.canSetDefault(row)) {
            this.$delete(row, 'defaultValue');
          }
        }
      }
      if (!this.templateConfig) {
        this.loading = true;
        try {
          const res = await this.$api.rdm.status.saveStatusRelConfig({ ...this.statusrel, config: this.config });
          if (res.Status !== 'OK') {
            return;
          }
          this.$Message.success(this.$t('message.savesuccess'));
        } finally {
          this.loading = false;
        }
      }
      this.$set(this.statusrel, 'config', this.config);
      this.close();
    },
    // 取消时直接销毁弹窗副本。
    close() {
      this.$emit('close');
    }
  },
  computed: {
    // 项目已有授权对象回显。
    authIdList() {
      return (this.config.authList || []).map(auth => auth.value).filter(Boolean);
    },
    // 项目已有处理人回显。
    userIdList() {
      return (this.config.userList || []).map(user => user.value).filter(Boolean);
    }
  }
};
</script>

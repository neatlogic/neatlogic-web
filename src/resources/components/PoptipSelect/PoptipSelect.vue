<template>
  <div
    v-click-outside:false="onClickOutside"
    v-click-outside:false.mousedown="onClickOutside"
    v-click-outside:false.touchstart="onClickOutside"
    class="select-container"
    tabindex="1"
    @click.stop
    @keydown.tab="handleKeydown"
  >
    <div v-if="!disabled">
      <Poptip
        ref="pop"
        v-model="isshow"
        :trigger="trigger"
        :width="updateWidth()"
        :placement="placement"
        transfer
        class="select-poptip"
      >
        <div
          ref="selectBox"
          class="type-select text-action bg-op overflow radius-sm"
          :class="isshow?'border-primary':validMesage? 'border-error':'border-base'"
          :style="getStyle"
        >
          <span v-if="selectValue">{{ showName(selectValue) }}</span>
          <span v-else class="text-tip">{{ placeholder }}</span>
          <i class="tsfont-down select-icon"></i>
          <i v-if="clearable" class="clearBtn text-icon ivu-icon tsfont-close-s bg-op" @click.stop="clearValue"></i>
        </div>
        <div slot="content" ref="dropdown" @click.stop>
          <div class="content-box">
            <div
              v-for="(item,index) in list"
              :key="index"
              class="content-list dividing-color text-action"
              :class="{'text-href':item[valueName] == selectValue}"
              @click="changeValue($event,item)"
            >
              <div class="poptip-label" :style="{'width':popLable+'px'}">
                <span v-if="isIcon" class="icon-type text-grey" :class="iconConfig[item[valueName]]?iconConfig[item[valueName]]:'tsfont-forminput'"></span>
                <OverflowTooltip class="label-tooltip" :content="item[textName]">
                  <span class="label-text overflow">{{ item[textName] }}</span>
                </OverflowTooltip>
              </div>
              <div class="text-tip type-tip pl-sm">{{ item[descriptionName] }}</div>
            </div>
          </div>
        </div>
      </Poptip>
      <input
        type="text"
        class="hidden"
        :placeholder="placeholder"
        @focus="toggleShow(true)"
      >
      <transition name="fade">
        <slot name="validMessage">
          <span
            v-if="validMesage != ''"
            class="form-error-tip"
            :title="validMesage"
            v-html="validMesage"
          ></span>
        </slot>
      </transition>
    </div>
    <div v-else>
      <div class="type-select border-color bg-disabled radius-sm tsform-edit-readonly" :style="getStyle">{{ showName(value) }}</div>
    </div>
  </div>
</template>
<script>
import {PoptipSelectStateMixin} from '@/resources/page-state/mixins/form/display-field-state-mixin.js';
import { directive as ClickOutside } from '@/resources/directives/v-click-outside-x.js';
export default {
  name: 'PoptipSelect',
  directives: { ClickOutside },
  components: {
  },
  filters: {},
  mixins: [PoptipSelectStateMixin],
  model: {
    prop: 'value',
    event: 'change'
  },
  props: {
    list: {
      type: Array,
      default: () => []
    },
    value: {
      type: String,
      default: ''
    },
    disabled: {
      type: Boolean,
      default: false
    },
    trigger: { type: String, default: 'click' },
    width: { //输入数值    输入百分比
      type: [String, Number],
      default: '100%'
    },
    popLable: {
      type: Number,
      default: 120
    },
    valueName: {
      //value渲染值
      default: 'value'
    },
    textName: {
      //text渲染值
      default: 'text'
    },
    descriptionName: {
      //description渲染值
      default: 'description'
    },
    isIcon: { //是否显示图标
      type: Boolean,
      default: false
    },
    isRequired: {
      type: Boolean,
      default: false
    },
    clearable: {
      type: Boolean,
      default: false
    },
    placeholder: {
      type: String,
      default() {
        return this.$t('page.pleaseselect');
      }
    },
    errorMessage: {
      type: String,
      default() {
        return this.$t('page.pleaseselect');
      }
    },
    placement: {
      type: String,
      default: 'bottom-start'
    },
    popWidth: {
      type: Number,
      default: 400
    }
  },
  data() {
    return {
      isshow: false,
      selectValue: '',
      iconConfig: {
        text: 'tsfont-forminput', //文本输入
        password: 'tsfont-lock', //密码
        file: 'tsfont-wenjian', //文件
        date: 'tsfont-calendar', //日期
        datetime: 'tsfont-riqishijian', //日期时间
        json: 'tsfont-json', //json
        select: 'tsfont-formselect', //下拉单选
        multiselect: 'tsfont-formselectcascader', //下拉多选
        time: 'tsfont-formtime', //时间
        radio: 'tsfont-circle-o', //单选
        checkbox: 'tsfont-check-square', //复选
        node: 'tsfont-blocks', //节点
        account: 'tsfont-userinfo', //账号
        textarea: 'tsfont-formtextarea', //文本域
        phase: 'tsfont-stage', //阶段
        switch: 'tsfont-canvas', //开关
        userselect: 'tsfont-group'
      },
      validMesage: ''
    };
  },
  methods: {
    changeValue(event, item) {
      let value = item ? item[this.valueName] : '';
      if (this.$utils.isSame(this.selectValue, value)) {
        return;
      }
      this.selectValue = value;
      this.isshow = false;
      this.$emit('change', this.selectValue);
      this.$emit('on-keydown', event, this.selectValue);
      this.validMesage = '';
    },
    onClickOutside(event) {
      const $el = this.$refs.dropdown ? this.$refs.dropdown || null : null;
      if (!$el || $el === event.target || $el.contains(event.target)) {
        return;
      }
      this.isshow = false;
    },
    handleKeydown(e) {
      //切tab的时候隐藏
      if (e.key == 'Tab' && e.type == 'keydown') {
        if (this.isshow) {
          this.isshow = false;
        }
      }
    },
    toggleShow(status) {
      if (!this.isshow && status) {
        this.isshow = true;
      }
    },
    clearValue() {
      //清除数据
      this.selectValue = '';
      this.$emit('change', this.selectValue);
      !this.isRequired && (this.validMesage = '');
    },
    valid() {
      let isValid = true;
      if (this.isRequired && !this.selectValue) {
        isValid = false;
        this.validMesage = this.errorMessage;
      } else {
        this.validMesage = '';
      }
      return isValid;
    }
  },
  computed: {
    showName() {
      return function(val) {
        let textName = '';
        let findItem = Array.isArray(this.list) ? this.list.find(i => i[this.valueName] == val) : null;
        if (findItem) {
          textName = findItem[this.textName];
        }
        return textName;
      };
    },
    getStyle: function() {
      let _this = this;
      let resultJson = {};

      if (typeof _this.width == 'number') {
        resultJson.width = _this.width + 'px';
      } else if (typeof _this.width == 'string') {
        resultJson.width = _this.width;
      }
      return resultJson;
    },
    updateWidth() {
      return () => {
        let width = this.popWidth;
        if (this.$el) {
          let $target = this.$el.querySelector('.type-select');
          let clientWidth = $target ? $target.clientWidth || 0 : 0;
          if (clientWidth > width) {
            width = clientWidth;
          }
        }
        return width;
      };
    }
  },
  watch: {
    value: {
      handler(val) {
        if (!this.$utils.isSame(this.selectValue, val)) {
          this.selectValue = this.$utils.deepClone(val);
        }
      },
      immediate: true
    }
  }
};
</script>
<style lang='less' scoped>
.content-box{
  max-height: 330px;
}
.content-list{
  display: flex;
  align-items: flex-start;
  &:not(:last-child){
    padding-bottom: 10px;
    margin-bottom: 10px;
    border-bottom:1px solid;
  }
  .type-label{
    display: flex;
    flex-shrink: 0;
    white-space: normal;
    overflow-wrap: anywhere;
    .icon-type{
      flex-shrink: 0;
    }
    .type-label-text{
      min-width: 0;
    }
  }
  .type-tip{
    flex: 1;
    min-width: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .poptip-label {
    display: flex;
    align-items: center;
    flex: none;
    min-width: 0;
    .label-tooltip {
      flex: 1;
      min-width: 0;
      .label-text {
        display: block;
      }
    }
  }
}
.type-select{
  position: relative;
  width: 100%;
  height: 32px;
  line-height: 30px;
  padding: 0 21px 0 10px;
  .select-icon{
    position: absolute;
    right: 8px;
    top: 0;
  }
  .clearBtn {
    position: absolute;
    right: 2px;
    top: 50%;
    -webkit-transform: translateY(-50%);
    transform: translateY(-50%);
    padding: 2px;
    font-size: 14px;
    cursor: pointer;
    display: none;
    opacity: 1;
  }
  &:hover {
    .clearBtn {
      display: block;
    }
  }
}
::v-deep .ivu-poptip-rel,
.ivu-poptip{
  width: 100%;
}
.icon-type{
  padding-right: 10px;
}
</style>

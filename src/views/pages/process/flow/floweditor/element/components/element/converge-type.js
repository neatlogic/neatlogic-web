import template from '../shape/polygon.vue';
import ports from './base/port-config.js';
import { isolationValid } from '@/views/pages/process/flow/floweditor/element/components/element/base/isolation-valid.js';
import { nameValid } from '@/views/pages/process/flow/floweditor/element/components/element/base/name-valid.js';
import { $t } from '@/resources/init.js';
import { convergeState } from '../../state/node-state.js';

export default {
  nlPageStateMixins: [convergeState],
  name: $t('term.process.splitconverge'),
  type: 'converge',
  isVue: true, //需要声明是vue组件
  config: {
    component: template,
    ports: ports,
    size: { width: 68, height: 68 }
  },
  event: {},
  setting: {
    resizable: false,
    deleteable: true,
    draggable: true,
    selectable: true,
    linkin: true,
    linkout: true
  },
  oldSetting: {
    shape: 'L-triangle:R-triangle',
    icon: '#tsfont-shunt'
  },
  validateConnection({ editor, sourceCell, targetCell }) {
    const allNextNodeIdList = editor.getAllNextNodeId(targetCell, 'forward');
    if (allNextNodeIdList.includes(sourceCell.id)) {
      return false;
    }
    return true;
  },
  //流程保存时校验数据
  valid({ node, graph, view }) {
    let validList = [];
    //校验孤岛节点
    validList.push(...isolationValid.valid({ node, graph, view }));
    //校验节点名称
    validList.push(...nameValid.valid({ node, graph, view }));

    return validList;
  }
};

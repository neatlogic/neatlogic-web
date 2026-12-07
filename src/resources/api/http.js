import Vue from 'vue';
import axios from 'axios';
import ViewUI from 'neatlogic-ui/iview/index.js';
import utils from '@/resources/assets/js/util';
import { $t } from '@/resources/init.js';
import store from '@/resources/store';
import { ensureRequestTimezone, timezonePageIsStale } from '@/resources/assets/js/userTimezone';

Vue.prototype.$axios = axios;
const tip = ({desc, onClose, name, title, type = 'error', duration = 4.5, errorDetail = ''}) => {
  const state = Vue.observable({ // 将普通对象转为响应式对象
    isExpanded: false
  });
  let config = {
    title: title || $t('message.apiexception'),
    duration: duration,
    render: h => {
      return h('div', [
        h('div', {
          style: {
            display: 'flex',
            justifyContent: 'space-between'
          }
        }, [
          h('span', {
            class: errorDetail ? ['cursor-pointer', state.isExpanded ? 'tsfont-drop-down' : 'tsfont-drop-right'] : [],
            style: {
              marginLeft: errorDetail ? '-4px' : 0,
              wordBreak: 'break-all'// 允许任意字符串内换行
            },
            on: {
              click: () => {
                state.isExpanded = !state.isExpanded;
              }
            }
          }, desc),
          errorDetail
            ? h('span', {
              class: ['tsfont-copy', 'text-action'],
              on: {
                click: () => {
                  utils.copyText('', errorDetail);
                }
              }
            }, $t('message.copy')) : null
        ]),
        state.isExpanded && errorDetail ? h('div', {
          style: {
            overflow: 'scroll',
            maxHeight: '300px',
            marginTop: '10px'
          }
        }, [
          h('p', {
            class: ['pr-sm'],
            style: {
              fontSize: '12px'
            }
          }, errorDetail)
        ]) : null
      ]
      );
    }
  };
  onClose &&
    Object.assign(config, {
      onClose: onClose
    });
  name &&
    Object.assign(config, {
      name: name + new Date().getTime()
    });
  ViewUI.Notice[type](config);
};

const preLang = (text, value) => {
  //在json里面对语言进行预处理，主要是为了处理接口返回过来的文案，有些文案不需要转换
  let arr = typeof text == 'string' ? text.split('.') : [];
  let text1 = $t(text, value);
  if (!(arr.length < 1 || text1 == text)) {
    text = text1;
  }
  return text;
};

var instance = Vue.prototype.$axios.create({
  //创建axios实例
  //timeout: 1000 * 20,
  //headers: {'Authorization': utils.getCookie('neatlogic_authorization') ? utils.getCookie('neatlogic_authorization') : ''}
});
instance.defaults.headers.get['source'] = 'pc'; //post请求头
instance.defaults.headers.post['source'] = 'pc'; //post请求头
instance.defaults.headers.post['Content-Type'] = 'application/json'; //post请求头
instance.defaults.baseURL = BASEURLPREFIX; //默认接口前缀
instance.CancelToken = axios.CancelToken;

if (AUTHTYPE) {
  instance.defaults.headers.post['AuthType'] = AUTHTYPE;
}

//sessionStorage.setItem('neatlogic_authorization'
/**
 * 跳转登录页
 * 携带当前页面路由，以期在登录页面完成登录后返回当前页面
 */
const toLogin = (url, status) => {
  let splitParam = '';
  let queryParam = '';
  if (status) {
    splitParam = `&httpresponsestatuscode=${status}`;
    queryParam = `?httpresponsestatuscode=${status}`;
  }
  if (url) {
    window.location.href = handleUrl(url, splitParam, queryParam);
  } else {
    try {
      let path = Vue.prototype.$tsrouter.currentRoute.fullPath == '/' ? window.location.href.split(MODULEID + '.html#')[1] : Vue.prototype.$tsrouter.currentRoute.fullPath;
      window.location.href = HOME + '/login.html#?tenant=' + TENANT + splitParam + '&redirect=' + MODULEID + '.html#' + path;
    } catch (e) {
      console.log(e);
      window.location.href = HOME + '/login.html#?tenant=' + TENANT + splitParam;
    }
  }
};
const handleUrl = (url, splitParam, queryParam) => {
  // 处理url后面带？还有不带？的情况
  if (splitParam && url) {
    return `${url}${url.includes('?') ? splitParam : queryParam}`;
  }
  return url;
};
const toResetPassword = () => {
  let path = '/';
  if (Vue.prototype.$tsrouter) {
    path = Vue.prototype.$tsrouter.currentRoute.fullPath;
  }
  const redirect = MODULEID + '.html#' + path;
  const url =
      sessionStorage.getItem('PWD_EXPIRED_DIRECT_URL') ||
      `${HOME}/index.html#/reset-password?redirect=${encodeURIComponent(
        redirect
      )}`;
    // 标记
  sessionStorage.setItem('PWD_FORCE_REDIRECTED', '1');
  store.commit('setPwdRedirected', true);
  location.replace(url);
};
// 已确认账号的请求仅在时区 Cookie 缺失或无效时补齐。
instance.interceptors.request.use(async config => {
  //暂时不能放这，后面考虑路由策略
  //console.log(document.visibilityState);
  // if (document.visibilityState !== 'visible') {
  //   // 如果不在浏览器当前tab，tab中的页面无法发送请求
  //   return Promise.reject(new Error('Tab is not active'));
  // }
  if (!config.skipTimezoneCookie) {
    // 先拦下旧页面已经生成的业务参数，避免带着另一标签页的新 Cookie 发出。
    if (timezonePageIsStale()) throw new axios.CanceledError();
    const pending = ensureRequestTimezone();
    if (pending) {
      await pending;
      if (timezonePageIsStale()) throw new axios.CanceledError();
    }
  }
  if (config.method === 'post' && config.contentType != 'multipart/form-data') {
    config.data = JSON.stringify(config.data || {});
  }
  const { userId } = utils?.getUserInfo() || {};
  if (userId) {
    config.headers['x-userid'] = userId;
  }
  return config;
});

//返回数据
instance.interceptors.response.use(
  response => {
    // 对响应数据做点什么
    // const token = utils.getCookie('neatlogic_authorization');
    // if (!token || token == null) {
    //   toLogin();
    // }
    let res = response.request.responseType ? response : response.data;
    return Promise.resolve(res);
  },
  error => {
    if (axios.isCancel(error)) return Promise.reject(error);
    if (error && error.response) {
      if (error.response.config && error.response.config.headers.unConsole) {
        //请求时多携带{unConsole: 1}默认为异常不需要用通用类的异常抛出
        //console.log(error.response.data.Message || error.response.data);
      } else if ([520, 530].includes(error.response.status) && error.response.config?.localBusinessError === true) {
        // 局部业务和入参校验失败保留 AxiosError；鉴权及其他系统异常仍走全局处理。
        // 530 原本仅向页面抛出 Message，保留响应可避免与已提示的 500/429 字符串混淆。
        return Promise.reject(error);
      } else if (error.response.data instanceof Blob) {
        const reader = new FileReader();
        reader.onload = () => {
          let data;
          try {
            data = JSON.parse(reader.result);
          } catch (parseError) {
            if (error.response.status !== 413) throw parseError;
            // 网关可能返回 HTML 或空内容，413 仍须显示请求体超限提示。
            console.error('Failed to parse 413 response', parseError);
          }
          errorHandle({ ...error.response, data });
        };
        if (error.response.status === 413) {
          reader.onerror = () => {
            console.error('Failed to read 413 response', reader.error);
            errorHandle({ ...error.response, data: null });
          };
        }
        reader.readAsText(error.response.data, 'utf-8');
      } else {
        errorHandle(error.response);
      }
      return Promise.reject(error);
    } else if (!error) {
      if (!window.navigator.onLine) {
        tip({ desc: $t('message.networkconnectionfailed') });
      } else {
        return Promise.reject(error);
      }
    }
  }
);
/**
 * 请求失败后的错误统一处理
 */
const errorHandle = res => {
  let status = res.status;
  let other = preLang(res.data?.Message, res.data?.Param);
  let rejectSource = '';
  if (res.data?.Return) {
    if (res.data.Return.rejectSource == 'tenant') {
      rejectSource = $t('message.tenantratelimit', { rate: res.data.Return.tenantRate });
    } else if (res.data.Return.rejectSource == 'api') {
      rejectSource = $t('message.apiratelimit', { rate: res.data.Return.apiRate });
    }
  }
  // 状态码判断
  switch (status) {
    case 401:
      toLogin();
      break;
    case 403:
      tip({
        desc: $t('message.sessionexpired'),
        onClose: () => {
          Vue.prototype.$utils.removeCookie('neatlogic_authorization');
          toLogin();
        }
      });
      break;
    case 404:
      console.log($t('message.urlnotfound', { target: res.config.url }));
      break;
    case 413:
      // 保留原始 AxiosError 供页面结束等待状态，超限不会触发登录跳转。
      tip({
        desc: typeof other === 'string' && other.trim() ? other : $t('message.requestbodytoolarge'),
        name: res.config.url,
        title: $t('page.tip'),
        type: 'info'
      });
      break;
    case 429:
      // 接口设置访问次数限制
      tip({
        desc: rejectSource,
        name: res.config.url,
        title: $t('page.tip'),
        type: 'info'
      });
      throw rejectSource;
    case 500:
      //未知的接口问题
      tip({
        desc: $t('message.servererror'),
        duration: 0,
        errorDetail: res.data.Message
      });
      throw res.data.Message; //把后端返回的错误信息抛出到页面中，这样页面可以catch这些错误做一些处理
    case 502:
      //已知的接口问题
      //后端没有主动设置该状态码，可能是Bad Gateway/错误的网关
      window.location.href = '/500.html';
      // 跳到服务器错误页面
      break;
    case 521:
      //租户问题，需要跳出系统重新输入租户
      Vue.prototype.$utils.removeCookie('neatlogic_authorization');
      window.location.href = '/404.html';
      break;
    case 522:
      // 认证类型失败
      Vue.prototype.$utils.removeCookie('neatlogic_authorization');
      toLogin(res.data && res.data.DirectUrl ? res.data.DirectUrl : null, status);
      // console.log(res.data.DirectUrl);
      break;
    case 523: // 没有资源权限
    case 526: // 对象不存在
      //用户权限不足，跳回每一个路由的404页面提示无访问权限
      Vue.prototype.$tsrouter.replace({
        path: '/no-authority',
        query: {
          des: res.data && res.data.Message ? res.data.Message : $t('message.noauth')
        }
      });
      break;
    case 520: // 运行已知错误
    case 524: // 重复提交表单
    case 525: // 认证类型不存在
    case 550: // license 认证失败
      tip({
        desc: other,
        name: res.config.url,
        title: $t('page.tip'),
        type: 'info'
      });
      throw res;
    case 527:
      //会话已超时或已被终止,重新登录
      Vue.prototype.$utils.removeCookie('neatlogic_authorization');
      toLogin(res.data && res.data.DirectUrl ? res.data.DirectUrl : null);
      break;
    case 530:
      //接口参数不符合规范
      throw res.data.Message; //把后端返回的校验信息抛出到页面中
    case 533:
      //密码重置
      toResetPassword();
      break;
    default:
      console.error($t('message.urlnotfoundwithreason', { target: res.config.url, reason: res.data.Message ? res.data.Message : res.data }));
  }
};
Vue.prototype.$https = instance;
export default instance;

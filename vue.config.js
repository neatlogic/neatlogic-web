const path = require('path');
const glob = require('glob');
const CopyPlugin = require('copy-webpack-plugin');
let copyPath = '';
let src = './src';
let baseImg = './public/resource';
let commercialModule = './src/commercial-module';
let communityModule = './src/community-module';
let localUrl = '../neatlogic-web/src/resources';
let pageTitle = 'neatlogic'; //页面标题名称
const apiConfig = require('./apiconfig.json');
const { urlPrefix } = apiConfig;
// tenantName只支持字符串：非空时只允许该租户；为空时允许任意租户，并从URL第一段识别。
const tenantName = typeof apiConfig.tenantName === 'string' ? apiConfig.tenantName.trim() : '';
let faviconIcon = './public/resource/img/common/tsfavicon.png';
let importCustomConfig = glob.sync(`${commercialModule}/**/customconfig.js`) || [];
importCustomConfig.forEach(filePath => {
  if (filePath) {
    let { tableStyle, title, loginTitle, imgPath, publicPath = '', faviconIconPath } = require(filePath);
    copyPath = publicPath;
    if (loginTitle) {
      process.env.VUE_APP_LOGINTITLE = loginTitle || 'welcome';
    }
    if (tableStyle) {
      process.env.VUE_APP_TABLESTRYLE = tableStyle;
    }
    if (title) {
      pageTitle = title;
    }
    if (imgPath) {
      baseImg = imgPath;
    }
    if (faviconIconPath) {
      faviconIcon = faviconIconPath;
    }
  }
});
function getPages(pageList) {
  const pages = {};
  if (!pageList) {
    const pagePath = glob.sync(src + '/views/pages/*/router.js');
    let pagePathList = [...pagePath];
    let defaultModuleList = getAllModuleList([], JSON.parse(JSON.stringify(pagePath)));

    //加载开源模块路由
    let importCommunityModulePathList = glob.sync(`${communityModule}/**/router.js`) || [];
    let communityModuleList = [];
    if (importCommunityModulePathList && importCommunityModulePathList.length > 0) {
      importCommunityModulePathList.forEach(filePath => {
        let moduleName = filePath.match(/\/([a-zA-Z0-9_-]+)\/router\.js$/)[1];
        if (moduleName && !defaultModuleList.includes(getModuleName(moduleName))) {
          // 剔除非模块的情况，如自定义页面或者自定义组件
          pagePathList.push(filePath);
          communityModuleList.push(getModuleName(moduleName));
        }
      });
    }

    //加载商业模块路由
    let importModulePathList = glob.sync(`${commercialModule}/**/router.js`) || [];
    let commercialModuleList = [];
    if (importModulePathList && importModulePathList.length > 0) {
      importModulePathList.forEach(filePath => {
        let moduleName = filePath.match(/\/([a-zA-Z0-9_-]+)\/router\.js$/)[1];
        if (moduleName && !defaultModuleList.includes(getModuleName(moduleName))) {
          // 剔除非模块的情况，如自定义页面或者自定义组件
          pagePathList.push(filePath);
          commercialModuleList.push(getModuleName(moduleName));
        }
      });
    }

    pagePathList.forEach(filePath => {
      let moduleName = filePath.match(/\/([a-zA-Z0-9_-]+)\/router\.js$/)[1];

      const newpage = {};
      let filename = getModuleName(moduleName);
      let pageLogin = `${pageTitle}-${filename}`;
      if (`${filename}` == 'login') {
        pageLogin = `${pageTitle}`;
      }
      let entry = `${src}/views/pages/${filename}/${filename}.js`;
      if (communityModuleList.includes(filename)) {
        entry = `${communityModule}/${moduleName}/${filename}.js`;
      } else if (commercialModuleList.includes(filename)) {
        entry = `${commercialModule}/${moduleName}/${filename}.js`;
      }
      const entryPath = path.resolve(__dirname, entry);
      const needEntry = glob.sync(entryPath);
      if (needEntry.length > 0) {
        newpage[filename] = {
          entry: entry,
          template: `public/index.html`,
          filename: `${filename}.html`,
          title: pageLogin, // 标题名称+参数
          chunks: [`chunk-vendors`, `chunk-common`, filename]
        };
        Object.assign(pages, newpage);
      }
    });
  } else {
    //eg:['process','dashboard']
    let list = typeof pageList == 'string' ? JSON.parse(pageList) : pageList;
    list.forEach(filePath => {
      const newpage = {};
      newpage[filePath] = {
        entry: `${src}/views/pages/${filePath}/${filePath}.js`,
        template: `public/index.html`,
        filename: `${filePath}.html`,
        title: `${pageTitle}-${filePath}`, // 标题名称+参数
        chunks: [`chunk-vendors`, `chunk-common`, filePath]
      };
      Object.assign(pages, newpage);
    });
  }
  //console.log('pages', JSON.stringify(pages));
  return pages;
}
function getTenantPages(pages) {
  if (process.env.NODE_ENV !== 'development' || !tenantName) {
    return pages;
  }
  // 配置固定租户时，Vue CLI多页入口需要加上租户目录，便于直接访问/tenant/page.html。
  const tenantPages = {};
  Object.keys(pages).forEach(pageName => {
    const tenantPageName = `${tenantName}_${pageName}`;
    tenantPages[tenantPageName] = {
      ...pages[pageName],
      filename: `${tenantName}/${pages[pageName].filename}`,
      chunks: [`chunk-vendors`, `chunk-common`, tenantPageName]
    };
  });
  return tenantPages;
}
function getModuleName(moduleName) {
  // 截取neatlofic-web-xxx xxx值
  let currentModuleName = moduleName ? JSON.parse(JSON.stringify(moduleName)) : '';
  return (currentModuleName && currentModuleName.split('-') && currentModuleName.split('-').pop()) || currentModuleName;
}
function getAllModuleList(defaultModuleList, modulePathList = []) {
  // 获取所有非自定义模块
  let moduleList = [];
  modulePathList.forEach(filePath => {
    if (filePath) {
      const moduleName = filePath.match(/\/([a-zA-Z0-9_-]+)\/router\.js$/)[1];
      if (moduleName && getModuleName(moduleName) && !defaultModuleList.includes(getModuleName(moduleName))) {
        moduleList.push(getModuleName(moduleName));
      }
    }
  });
  return moduleList;
}

function resolve(dir) {
  return path.join(__dirname, dir);
}
function getTenantNameFromReq(req) {
  // pathRewrite后req.url可能已经变成/neatlogic/...，因此优先使用前面缓存的租户或originalUrl。
  const requestTenantName = req.neatlogicTenantName || (req.originalUrl || req.url).match(/^\/([^/]+)/)?.[1];
  if (!requestTenantName || (tenantName && requestTenantName !== tenantName)) {
    return '';
  }
  req.neatlogicTenantName = requestTenantName;
  return requestTenantName;
}
function setTenantHeader(proxyReq, req) {
  // 后端通过Tenant请求头识别租户，不能再使用固定的apiconfig租户。
  const tenantName = getTenantNameFromReq(req);
  if (tenantName) {
    proxyReq.setHeader('Tenant', tenantName);
  }
}
function checkTenant(req, res) {
  const tenantName = getTenantNameFromReq(req);
  if (tenantName) {
    // 同时写入原始请求头，避免代理库在不同钩子阶段读取不到动态租户。
    req.headers.Tenant = tenantName;
    req.headers.tenant = tenantName;
    return undefined;
  }
  res.statusCode = 404;
  res.end('Tenant is not configured');
  return false;
}
function getHistoryApiFallbackRewrites() {
  if (tenantName) {
    return [
      {
        from: new RegExp(`^/${tenantName}/(?!.*\\.(?:js|css|json|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|map)$).*`),
        to: `/${tenantName}/index.html`
      }
    ];
  }
  return [
    {
      from: /^\/[^/]+\/([^/]+\.html)$/,
      to: context => `/${context.parsedUrl.pathname.split('/')[2]}`
    },
    {
      from: /^\/[^/]+\/(?!.*\.(?:js|css|json|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|map)$).*/,
      to: '/index.html'
    }
  ];
}
const copyRsPack = copyPath
  ? [
    {
      from: resolve(copyPath), // 需要复制的目录
      to: resolve('dist/'), // 复制到目标目录
      force: true,
      filter: resourcePath => {
        return resourcePath.endsWith('.html'); // 只复制 .html 文件
      },
      noErrorOnMissing: true // 当没有找到对应的文件或目录时，忽略错误
    },
    {
      from: resolve(copyPath),
      to: resolve('dist/resource/'),
      filter: resourcePath => {
        return !resourcePath.endsWith('.html');
      },
      force: true,
      noErrorOnMissing: true
    }
  ]
  : [];
const copyFavicon = faviconIcon
  ? [
    {
      from: resolve(faviconIcon),
      to: resolve('dist/resource/img/common/'),
      force: true,
      noErrorOnMissing: true
    }
  ]
  : [];
module.exports = {
  css: {
    loaderOptions: {
      less: {
        lessOptions: {
          javascriptEnabled: true,
          globalVars: {
            'top-height': '50px',
            'actionbar-height': '50px',
            'space-normal': '16px',
            'space-md': '12px',
            'space-sm': '10px',
            'space-icon': '3px'
          }
        }
      }
    }
  },
  publicPath: '/', // 修复打包不需要带租户的问题
  assetsDir: 'resource',
  productionSourceMap: false,
  runtimeCompiler: true,
  pages: getTenantPages(getPages(process.env.VUE_APP_PAGE_LIST)),
  configureWebpack: {
    performance: {
      hints: false
    },
    plugins: [
      new CopyPlugin({
        patterns: [...copyRsPack, ...copyFavicon]
      })
    ]
  },
  chainWebpack: config => {
    config.module.rule('vue').use('vue-path-injector').loader(require.resolve('./vue-path-injector.js')).after('vue-loader').end();
    config.resolve.alias.set('@', resolve(src));
    config.resolve.alias.set('base-module', resolve(localUrl));
    config.resolve.alias.set('@img-module', resolve(baseImg));
    config.resolve.alias.set('assets', resolve(src + '/resources/assets'));
    config.resolve.alias.set('@publics', resolve('./public/resource'));
    config.resolve.alias.set('components', resolve(src + '/resources/components'));
    config.resolve.alias.set('pages', resolve(src + '/views/pages'));
    config.resolve.alias.set('api', resolve(src + '/resources/api'));
    config.resolve.alias.set('css-module', resolve(src + '/resources/assets/css'));
    // config.plugins.delete('prefetch');
    // config.plugins.delete('preload');

    // if (process.env.NODE_ENV === 'production') {
    //   config.optimization.minimize(true);
    //   config.optimization.splitChunks({
    //     chunks:'all',
    //     cacheGroups: {
    //       libs: {
    //         name: 'chunk-libs',
    //         test: /[\\/]node_modules[\\/]/,
    //         priority: 10,
    //         chunks: 'initial'
    //       },
    //       antv:{
    //         name: 'chunk-antv',
    //         priority: 20,
    //         test: /[\\/]node_modules[\\/]_?@antv(.*)/
    //       },
    //       tsUI: {
    //         name: 'chunk-tsUI',
    //         priority: 21,
    //         test: /[\\/]node_modules[\\/]_?neatlogic-ui(.*)/
    //       },
    //       lodash: {
    //         name: 'chunk-lodash',
    //         priority: 22,
    //         test: /[\\/]node_modules[\\/]_?lodash(.*)/
    //       }
    //     }
    //   });
    // }
  },
  devServer: {
    open: tenantName ? `/${tenantName}/login.html` : true,
    port: '8081',
    https: false,
    hot: true,
    client: {
      overlay: false
    },
    // tenantName为空时，/任意租户/page.html回退到/page.html，但浏览器地址栏保留租户段供前端识别。
    historyApiFallback: {
      rewrites: getHistoryApiFallbackRewrites()
    },
    //disableHostCheck: true,
    proxy: {
      '/([^/]+)/anonymous/api/': {
        target: urlPrefix,
        changeOrigin: true,
        secure: false,
        bypass: checkTenant,
        onProxyReq: setTenantHeader,
        pathRewrite: {
          '^/([^/]+)/anonymous/api/(.*)': '/neatlogic/anonymous/api/$2'
        }
      },
      '/([^/]+)/any/api/': {
        target: urlPrefix,
        changeOrigin: true,
        secure: false,
        bypass: checkTenant,
        onProxyReq: setTenantHeader,
        pathRewrite: {
          '^/([^/]+)/any/api/(.*)': '/neatlogic/any/api/$2'
        }
      },
      '/([^/]+)/public/api/': {
        target: urlPrefix,
        changeOrigin: true,
        secure: false,
        bypass: checkTenant,
        onProxyReq: setTenantHeader,
        pathRewrite: {
          '^/([^/]+)/public/api/(.*)': '/neatlogic/public/api/$2'
        }
      },
      '/([^/]+)/mcp': {
        target: urlPrefix,
        changeOrigin: true,
        secure: false,
        bypass: checkTenant,
        onProxyReq: setTenantHeader,
        pathRewrite: {
          '^/([^/]+)/mcp(.*)': '/neatlogic/api/mcp$2'
        }
      },
      '/([^/]+)/api/': {
        target: urlPrefix,
        changeOrigin: true,
        secure: false,
        bypass: checkTenant,
        onProxyReq: setTenantHeader,
        pathRewrite: {
          '^/([^/]+)/api/(.*)': '/neatlogic/api/$2'
        }
      },
      '/([^/]+)/([^/]+)/check': {
        target: urlPrefix,
        changeOrigin: true,
        secure: false,
        bypass: checkTenant,
        onProxyReq: setTenantHeader,
        pathRewrite: {
          '^/([^/]+)/([^/]+)/check$': '/neatlogic/$2/check/$1'
        },
        headers: {
          Env: 'uat'
        }
      }
    }
    // ,
    // progress:false
  },
  // 将less挂到全局
  pluginOptions: {
    'style-resources-loader': {
      preProcessor: 'less',
      patterns: []
      // patterns: [path.resolve(__dirname, "./src/resources/assets/css/variable.less")]
    }
  }
};

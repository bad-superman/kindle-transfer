const path = require("path");

const config = {
  projectName: "kindle-transfer-sender",
  date: "2026-12-31",
  designWidth: 390,
  deviceRatio: { 390: 1 },
  sourceRoot: "src",
  outputRoot: "../../public/send",
  plugins: [],
  defineConstants: {
    FEATURE_CONVERT: JSON.stringify(process.env.FEATURE_CONVERT === "1"),
    CONVERT_API_BASE: JSON.stringify(process.env.CONVERT_API_BASE || ""),
  },
  copy: {
    patterns: [{ from: "public/manifest.webmanifest", to: "../../public/send/manifest.webmanifest" }],
    options: {},
  },
  framework: "react",
  compiler: "webpack5",
  cache: { enable: false },
  alias: {
    "@core": path.resolve(__dirname, "../../../packages/core/src"),
    "@shared": path.resolve(__dirname, "../../../packages/shared"),
  },
  mini: {},
  h5: {
    postcss: {
      pxtransform: {
        enable: false,
      },
    },
    publicPath: "/send/",
    staticDirectory: "assets",
    router: {
      mode: "hash",
      customRoutes: {
        "/pages/send/index": "/",
        "/pages/convert/index": "/convert",
        "/pages/help/index": "/help",
        "/pages/help/guide": "/help/guide",
        "/pages/help/formats": "/help/formats",
        "/pages/help/faq": "/help/faq",
        "/pages/help/privacy": "/help/privacy",
      },
    },
    output: {
      filename: "assets/[name].[contenthash:8].js",
      chunkFilename: "assets/[name].[contenthash:8].js",
    },
    miniCssExtractPluginOption: {
      filename: "assets/[name].[contenthash:8].css",
      chunkFilename: "assets/[name].[contenthash:8].css",
    },
    webpackChain(chain) {
      chain.merge({ performance: { hints: false } });
      chain.resolve.extensions.add(".ts").add(".tsx");
      chain.module
        .rule("workspace-ts")
        .test(/\.tsx?$/)
        .include.add(path.resolve(__dirname, "../../../packages"))
        .end()
        .use("babel")
        .loader(require.resolve("babel-loader"));
    },
  },
};

module.exports = function (merge) {
  return merge({}, config);
};

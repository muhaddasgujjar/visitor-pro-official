/**
 * babel-preset-expo turns the React Compiler on for app builds (app.json experiments.reactCompiler).
 * Jest does not pass that setting, so the compiler is added here for tests too: they then run the same
 * memoized components the phone runs (Milestone 8, performance). Never for node_modules.
 */
module.exports = function (api) {
  const isTest = api.env('test');
  return {
    presets: ['babel-preset-expo'],
    overrides: isTest ? [{ exclude: /node_modules/, plugins: [['babel-plugin-react-compiler', { target: '19' }]] }] : [],
  };
};

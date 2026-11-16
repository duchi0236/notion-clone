import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToString } = require("react-dom/server");

function loadClient() {
  let factory;
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(registration) {
          factory = registration.factory;
        },
      },
    },
  };
  vm.runInNewContext(readFileSync(new URL("../client/client.js", import.meta.url), "utf8"), sandbox, {
    filename: "client.js",
  });
  assert.equal(typeof factory, "function", "client bundle should register a factory");
  return factory;
}

function mountClient() {
  const factory = loadClient();
  const registrations = [];
  const ctx = {
    slots: {
      inject(_name, callback) {
        callback();
      },
      register(options, component) {
        registrations.push({ options, component });
        return () => {};
      },
    },
  };
  const exports = factory((request) => {
    if (request === "react") return React;
    throw new Error(`unexpected require: ${request}`);
  });
  exports.apply(ctx);
  return { exports, registrations };
}

test("registers a sidebar panel and its main page", () => {
  const { exports, registrations } = mountClient();
  assert.equal(exports.name, "clawnote-client");
  assert.equal(exports.inject.length, 1);
  assert.equal(exports.inject[0], "slots");

  const main = registrations.find((entry) => entry.options.name === "main");
  const sidebar = registrations.find((entry) => entry.options.name === "sidebar.panellist");
  assert.ok(main, "main panel should be registered");
  assert.equal(main.options.key, "clawnote");
  assert.ok(sidebar, "sidebar entry should be registered");
  assert.equal(sidebar.options.id, "clawnote");
  assert.equal(sidebar.options.label(), "ClawNote");
  assert.equal(typeof sidebar.component, "function");
});

test("starts on the online workspace entry without showing quick search", () => {
  const { registrations } = mountClient();
  const main = registrations.find((entry) => entry.options.name === "main");
  const html = renderToString(React.createElement(main.component));

  assert.match(html, /ClawNote 工作台/);
  assert.match(html, /正在读取工作台地址/);
  assert.match(html, /快速搜索/);
  assert.match(html, /value="production" selected=""/);
  assert.doesNotMatch(html, /cn-search-input/);
  assert.doesNotMatch(html, /target="_blank"/);
});

test("renders the sidebar icon as an SVG", () => {
  const { registrations } = mountClient();
  const sidebar = registrations.find((entry) => entry.options.name === "sidebar.panellist");
  const html = renderToString(React.createElement(sidebar.component));
  assert.match(html, /^<svg/);
});

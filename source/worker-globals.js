globalThis.process = { env: {}, exit() {} };
globalThis.console.log = (text) => { if (text.startsWith("{")) postMessage(JSON.parse(text)); };

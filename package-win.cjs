// node package-win.cjs <app folder> <out folder>
const { packager } = require("@electron/packager");
packager({ dir: process.argv[2], out: process.argv[3], platform: "win32", arch: "x64", electronVersion: "40.10.6",
  overwrite: true, prune: false, asar: false, icon: __dirname + "/renderer/public/icon.ico",
  win32metadata: { CompanyName: "Gloamscale", ProductName: "Gloamscale", FileDescription: "Gloamscale" },
}).then((p) => console.log(p[0]));

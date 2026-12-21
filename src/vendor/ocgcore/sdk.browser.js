(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res) => function __init() {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/vendor/ocgcore/sdk/lib/ocgcore.sync.mjs
  var ocgcore_sync_exports = {};
  __export(ocgcore_sync_exports, {
    default: () => ocgcore_sync_default
  });
  var import_meta, Module, ocgcore_sync_default;
  var init_ocgcore_sync = __esm({
    "src/vendor/ocgcore/sdk/lib/ocgcore.sync.mjs"() {
      import_meta = {};
      Module = /* @__PURE__ */ (() => {
        return (async function(moduleArg = {}) {
          var moduleRtn;
          var g = moduleArg, aa, ba, ca = new Promise((a, b) => {
            aa = a;
            ba = b;
          }), da = import_meta.url, ea = "", fa;
          try {
            ea = new URL(".", da).href;
          } catch {
          }
          fa = async (a) => {
            a = await fetch(a, { credentials: "same-origin" });
            if (a.ok) return a.arrayBuffer();
            throw Error(a.status + " : " + a.url);
          };
          var ha = console.log.bind(console), h = console.error.bind(console), l, n, ia = false, t, u, v, x, z, ja, A, ka, la = false;
          function ma() {
            var a = n.buffer;
            g.HEAP8 = t = new Int8Array(a);
            v = new Int16Array(a);
            g.HEAPU8 = u = new Uint8Array(a);
            new Uint16Array(a);
            x = new Int32Array(a);
            z = new Uint32Array(a);
            ja = new Float32Array(a);
            ka = new Float64Array(a);
            A = new BigInt64Array(a);
            new BigUint64Array(a);
          }
          var B = 0, C = null;
          function E(a) {
            g.onAbort?.(a);
            a = "Aborted(" + a + ")";
            h(a);
            ia = true;
            a += ". Build with -sASSERTIONS for more info.";
            la && na();
            a = new WebAssembly.RuntimeError(a);
            ba(a);
            throw a;
          }
          var oa;
          async function pa(a) {
            if (!l) try {
              var b = await fa(a);
              return new Uint8Array(b);
            } catch {
            }
            if (a == oa && l) a = new Uint8Array(l);
            else throw "both async and sync fetching of the wasm failed";
            return a;
          }
          async function ra(a, b) {
            try {
              var c = await pa(a);
              return await WebAssembly.instantiate(c, b);
            } catch (d) {
              h(`failed to asynchronously prepare wasm: ${d}`), E(d);
            }
          }
          async function sa(a) {
            var b = oa;
            if (!l && "function" == typeof WebAssembly.instantiateStreaming) try {
              var c = fetch(b, { credentials: "same-origin" });
              return await WebAssembly.instantiateStreaming(c, a);
            } catch (d) {
              h(`wasm streaming compile failed: ${d}`), h("falling back to ArrayBuffer instantiation");
            }
            return ra(b, a);
          }
          var ta = (a) => {
            for (; 0 < a.length; ) a.shift()(g);
          }, ua = [], va = [], wa = () => {
            var a = g.preRun.shift();
            va.push(a);
          }, xa = "undefined" != typeof TextDecoder ? new TextDecoder() : void 0, F = (a, b = 0) => {
            for (var c = b + NaN, d = b; a[d] && !(d >= c); ) ++d;
            if (16 < d - b && a.buffer && xa) return xa.decode(a.subarray(b, d));
            for (c = ""; b < d; ) {
              var e = a[b++];
              if (e & 128) {
                var f = a[b++] & 63;
                if (192 == (e & 224)) c += String.fromCharCode((e & 31) << 6 | f);
                else {
                  var k = a[b++] & 63;
                  e = 224 == (e & 240) ? (e & 15) << 12 | f << 6 | k : (e & 7) << 18 | f << 12 | k << 6 | a[b++] & 63;
                  65536 > e ? c += String.fromCharCode(e) : (e -= 65536, c += String.fromCharCode(55296 | e >> 10, 56320 | e & 1023));
                }
              } else c += String.fromCharCode(e);
            }
            return c;
          }, ya = (a, b) => {
            for (var c = 0, d = a.length - 1; 0 <= d; d--) {
              var e = a[d];
              "." === e ? a.splice(d, 1) : ".." === e ? (a.splice(d, 1), c++) : c && (a.splice(d, 1), c--);
            }
            if (b) for (; c; c--) a.unshift("..");
            return a;
          }, za = (a) => {
            var b = "/" === a.charAt(0), c = "/" === a.slice(-1);
            (a = ya(a.split("/").filter((d) => !!d), !b).join("/")) || b || (a = ".");
            a && c && (a += "/");
            return (b ? "/" : "") + a;
          }, Aa = (a) => {
            var b = /^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/.exec(a).slice(1);
            a = b[0];
            b = b[1];
            if (!a && !b) return ".";
            b &&= b.slice(0, -1);
            return a + b;
          }, G = (a) => a && a.match(/([^\/]+|\/)\/*$/)[1], Ba = () => (a) => crypto.getRandomValues(a), Ca = (a) => {
            (Ca = Ba())(a);
          }, Da = (...a) => {
            for (var b = "", c = false, d = a.length - 1; -1 <= d && !c; d--) {
              c = 0 <= d ? a[d] : "/";
              if ("string" != typeof c) throw new TypeError("Arguments to path.resolve must be strings");
              if (!c) return "";
              b = c + "/" + b;
              c = "/" === c.charAt(0);
            }
            b = ya(b.split("/").filter((e) => !!e), !c).join("/");
            return (c ? "/" : "") + b || ".";
          }, Ea = [], Fa = (a) => {
            for (var b = 0, c = 0; c < a.length; ++c) {
              var d = a.charCodeAt(c);
              127 >= d ? b++ : 2047 >= d ? b += 2 : 55296 <= d && 57343 >= d ? (b += 4, ++c) : b += 3;
            }
            return b;
          }, Ga = (a, b, c, d) => {
            if (!(0 < d)) return 0;
            var e = c;
            d = c + d - 1;
            for (var f = 0; f < a.length; ++f) {
              var k = a.charCodeAt(f);
              if (55296 <= k && 57343 >= k) {
                var p = a.charCodeAt(++f);
                k = 65536 + ((k & 1023) << 10) | p & 1023;
              }
              if (127 >= k) {
                if (c >= d) break;
                b[c++] = k;
              } else {
                if (2047 >= k) {
                  if (c + 1 >= d) break;
                  b[c++] = 192 | k >> 6;
                } else {
                  if (65535 >= k) {
                    if (c + 2 >= d) break;
                    b[c++] = 224 | k >> 12;
                  } else {
                    if (c + 3 >= d) break;
                    b[c++] = 240 | k >> 18;
                    b[c++] = 128 | k >> 12 & 63;
                  }
                  b[c++] = 128 | k >> 6 & 63;
                }
                b[c++] = 128 | k & 63;
              }
            }
            b[c] = 0;
            return c - e;
          }, Ha = [];
          function Ia(a, b) {
            Ha[a] = { input: [], output: [], aa: b };
            Ja(a, Ka);
          }
          var Ka = { open(a) {
            var b = Ha[a.node.ka];
            if (!b) throw new H(43);
            a.R = b;
            a.seekable = false;
          }, close(a) {
            a.R.aa.ia(a.R);
          }, ia(a) {
            a.R.aa.ia(a.R);
          }, read(a, b, c, d) {
            if (!a.R || !a.R.aa.va) throw new H(60);
            for (var e = 0, f = 0; f < d; f++) {
              try {
                var k = a.R.aa.va(a.R);
              } catch (p) {
                throw new H(29);
              }
              if (void 0 === k && 0 === e) throw new H(6);
              if (null === k || void 0 === k) break;
              e++;
              b[c + f] = k;
            }
            e && (a.node.ca = Date.now());
            return e;
          }, write(a, b, c, d) {
            if (!a.R || !a.R.aa.ra) throw new H(60);
            try {
              for (var e = 0; e < d; e++) a.R.aa.ra(a.R, b[c + e]);
            } catch (f) {
              throw new H(29);
            }
            d && (a.node.V = a.node.T = Date.now());
            return e;
          } }, La = { va() {
            a: {
              if (!Ea.length) {
                var a = null;
                "undefined" != typeof window && "function" == typeof window.prompt && (a = window.prompt("Input: "), null !== a && (a += "\n"));
                if (!a) {
                  var b = null;
                  break a;
                }
                b = Array(Fa(a) + 1);
                a = Ga(a, b, 0, b.length);
                b.length = a;
                Ea = b;
              }
              b = Ea.shift();
            }
            return b;
          }, ra(a, b) {
            null === b || 10 === b ? (ha(F(a.output)), a.output = []) : 0 != b && a.output.push(b);
          }, ia(a) {
            0 < a.output?.length && (ha(F(a.output)), a.output = []);
          }, Da() {
            return { Na: 25856, Pa: 5, Ma: 191, Oa: 35387, La: [
              3,
              28,
              127,
              21,
              4,
              0,
              1,
              0,
              17,
              19,
              26,
              0,
              18,
              15,
              23,
              22,
              0,
              0,
              0,
              0,
              0,
              0,
              0,
              0,
              0,
              0,
              0,
              0,
              0,
              0,
              0,
              0
            ] };
          }, Ea() {
            return 0;
          }, Fa() {
            return [24, 80];
          } }, Ma = { ra(a, b) {
            null === b || 10 === b ? (h(F(a.output)), a.output = []) : 0 != b && a.output.push(b);
          }, ia(a) {
            0 < a.output?.length && (h(F(a.output)), a.output = []);
          } }, I = { Y: null, $() {
            return I.createNode(null, "/", 16895, 0);
          }, createNode(a, b, c, d) {
            if (24576 === (c & 61440) || 4096 === (c & 61440)) throw new H(63);
            I.Y || (I.Y = { dir: { node: { ba: I.N.ba, Z: I.N.Z, fa: I.N.fa, ja: I.N.ja, Aa: I.N.Aa, na: I.N.na, la: I.N.la, sa: I.N.sa, ma: I.N.ma }, stream: { X: I.O.X } }, file: {
              node: { ba: I.N.ba, Z: I.N.Z },
              stream: { X: I.O.X, read: I.O.read, write: I.O.write, xa: I.O.xa, za: I.O.za }
            }, link: { node: { ba: I.N.ba, Z: I.N.Z, ga: I.N.ga }, stream: {} }, ta: { node: { ba: I.N.ba, Z: I.N.Z }, stream: Na } });
            c = Oa(a, b, c, d);
            J(c.mode) ? (c.N = I.Y.dir.node, c.O = I.Y.dir.stream, c.P = {}) : 32768 === (c.mode & 61440) ? (c.N = I.Y.file.node, c.O = I.Y.file.stream, c.S = 0, c.P = null) : 40960 === (c.mode & 61440) ? (c.N = I.Y.link.node, c.O = I.Y.link.stream) : 8192 === (c.mode & 61440) && (c.N = I.Y.ta.node, c.O = I.Y.ta.stream);
            c.ca = c.V = c.T = Date.now();
            a && (a.P[b] = c, a.ca = a.V = a.T = c.ca);
            return c;
          }, Ta(a) {
            return a.P ? a.P.subarray ? a.P.subarray(0, a.S) : new Uint8Array(a.P) : new Uint8Array(0);
          }, N: {
            ba(a) {
              var b = {};
              b.Qa = 8192 === (a.mode & 61440) ? a.id : 1;
              b.Va = a.id;
              b.mode = a.mode;
              b.Wa = 1;
              b.uid = 0;
              b.Ua = 0;
              b.ka = a.ka;
              J(a.mode) ? b.size = 4096 : 32768 === (a.mode & 61440) ? b.size = a.S : 40960 === (a.mode & 61440) ? b.size = a.link.length : b.size = 0;
              b.ca = new Date(a.ca);
              b.V = new Date(a.V);
              b.T = new Date(a.T);
              b.Ba = 4096;
              b.Ka = Math.ceil(b.size / b.Ba);
              return b;
            },
            Z(a, b) {
              for (var c of ["mode", "atime", "mtime", "ctime"]) null != b[c] && (a[c] = b[c]);
              void 0 !== b.size && (b = b.size, a.S != b && (0 == b ? (a.P = null, a.S = 0) : (c = a.P, a.P = new Uint8Array(b), c && a.P.set(c.subarray(0, Math.min(b, a.S))), a.S = b)));
            },
            fa() {
              throw I.ua;
            },
            ja(a, b, c, d) {
              return I.createNode(a, b, c, d);
            },
            Aa(a, b, c) {
              try {
                var d = K(b, c);
              } catch (f) {
              }
              if (d) {
                if (J(a.mode)) for (var e in d.P) throw new H(55);
                Pa(d);
              }
              delete a.parent.P[a.name];
              b.P[c] = a;
              a.name = c;
              b.T = b.V = a.parent.T = a.parent.V = Date.now();
            },
            na(a, b) {
              delete a.P[b];
              a.T = a.V = Date.now();
            },
            la(a, b) {
              var c = K(a, b), d;
              for (d in c.P) throw new H(55);
              delete a.P[b];
              a.T = a.V = Date.now();
            },
            sa(a) {
              return [".", "..", ...Object.keys(a.P)];
            },
            ma(a, b, c) {
              a = I.createNode(a, b, 41471, 0);
              a.link = c;
              return a;
            },
            ga(a) {
              if (40960 !== (a.mode & 61440)) throw new H(28);
              return a.link;
            }
          }, O: { read(a, b, c, d, e) {
            var f = a.node.P;
            if (e >= a.node.S) return 0;
            a = Math.min(a.node.S - e, d);
            if (8 < a && f.subarray) b.set(f.subarray(e, e + a), c);
            else for (d = 0; d < a; d++) b[c + d] = f[e + d];
            return a;
          }, write(a, b, c, d, e, f) {
            b.buffer === t.buffer && (f = false);
            if (!d) return 0;
            a = a.node;
            a.V = a.T = Date.now();
            if (b.subarray && (!a.P || a.P.subarray)) {
              if (f) return a.P = b.subarray(c, c + d), a.S = d;
              if (0 === a.S && 0 === e) return a.P = b.slice(
                c,
                c + d
              ), a.S = d;
              if (e + d <= a.S) return a.P.set(b.subarray(c, c + d), e), d;
            }
            f = e + d;
            var k = a.P ? a.P.length : 0;
            k >= f || (f = Math.max(f, k * (1048576 > k ? 2 : 1.125) >>> 0), 0 != k && (f = Math.max(f, 256)), k = a.P, a.P = new Uint8Array(f), 0 < a.S && a.P.set(k.subarray(0, a.S), 0));
            if (a.P.subarray && b.subarray) a.P.set(b.subarray(c, c + d), e);
            else for (f = 0; f < d; f++) a.P[e + f] = b[c + f];
            a.S = Math.max(a.S, e + d);
            return d;
          }, X(a, b, c) {
            1 === c ? b += a.position : 2 === c && 32768 === (a.node.mode & 61440) && (b += a.node.S);
            if (0 > b) throw new H(28);
            return b;
          }, xa(a, b, c, d, e) {
            if (32768 !== (a.node.mode & 61440)) throw new H(43);
            a = a.node.P;
            if (e & 2 || !a || a.buffer !== t.buffer) {
              d = true;
              E();
              e = void 0;
              if (!e) throw new H(48);
              if (a) {
                if (0 < c || c + b < a.length) a.subarray ? a = a.subarray(c, c + b) : a = Array.prototype.slice.call(a, c, c + b);
                t.set(a, e);
              }
            } else d = false, e = a.byteOffset;
            return { Ya: e, Ja: d };
          }, za(a, b, c, d) {
            I.O.write(a, b, 0, d, c, false);
            return 0;
          } } }, Qa = (a, b) => {
            var c = 0;
            a && (c |= 365);
            b && (c |= 146);
            return c;
          }, Ra = null, Sa = {}, L = [], Ta = 1, M = null, Ua = false, Va = true, Wa = {}, H = class {
            name = "ErrnoError";
            constructor(a) {
              this.U = a;
            }
          }, Xa = class {
            ha = {};
            node = null;
            get flags() {
              return this.ha.flags;
            }
            set flags(a) {
              this.ha.flags = a;
            }
            get position() {
              return this.ha.position;
            }
            set position(a) {
              this.ha.position = a;
            }
          }, Ya = class {
            N = {};
            O = {};
            da = null;
            constructor(a, b, c, d) {
              a ||= this;
              this.parent = a;
              this.$ = a.$;
              this.id = Ta++;
              this.name = b;
              this.mode = c;
              this.ka = d;
              this.ca = this.V = this.T = Date.now();
            }
            get read() {
              return 365 === (this.mode & 365);
            }
            set read(a) {
              a ? this.mode |= 365 : this.mode &= -366;
            }
            get write() {
              return 146 === (this.mode & 146);
            }
            set write(a) {
              a ? this.mode |= 146 : this.mode &= -147;
            }
          };
          function O(a, b = {}) {
            if (!a) throw new H(44);
            b.pa ?? (b.pa = true);
            "/" === a.charAt(0) || (a = "//" + a);
            var c = 0;
            a: for (; 40 > c; c++) {
              a = a.split("/").filter((p) => !!p);
              for (var d = Ra, e = "/", f = 0; f < a.length; f++) {
                var k = f === a.length - 1;
                if (k && b.parent) break;
                if ("." !== a[f]) if (".." === a[f]) if (e = Aa(e), d === d.parent) {
                  a = e + "/" + a.slice(f + 1).join("/");
                  continue a;
                } else d = d.parent;
                else {
                  e = za(e + "/" + a[f]);
                  try {
                    d = K(d, a[f]);
                  } catch (p) {
                    if (44 === p?.U && k && b.Ha) return { path: e };
                    throw p;
                  }
                  !d.da || k && !b.pa || (d = d.da.root);
                  if (40960 === (d.mode & 61440) && (!k || b.oa)) {
                    if (!d.N.ga) throw new H(52);
                    d = d.N.ga(d);
                    "/" === d.charAt(0) || (d = Aa(e) + "/" + d);
                    a = d + "/" + a.slice(f + 1).join("/");
                    continue a;
                  }
                }
              }
              return { path: e, node: d };
            }
            throw new H(32);
          }
          function Za(a) {
            for (var b; ; ) {
              if (a === a.parent) return a = a.$.ya, b ? "/" !== a[a.length - 1] ? `${a}/${b}` : a + b : a;
              b = b ? `${a.name}/${b}` : a.name;
              a = a.parent;
            }
          }
          function $a(a, b) {
            for (var c = 0, d = 0; d < b.length; d++) c = (c << 5) - c + b.charCodeAt(d) | 0;
            return (a + c >>> 0) % M.length;
          }
          function Pa(a) {
            var b = $a(a.parent.id, a.name);
            if (M[b] === a) M[b] = a.ea;
            else for (b = M[b]; b; ) {
              if (b.ea === a) {
                b.ea = a.ea;
                break;
              }
              b = b.ea;
            }
          }
          function K(a, b) {
            var c = J(a.mode) ? (c = P(a, "x")) ? c : a.N.fa ? 0 : 2 : 54;
            if (c) throw new H(c);
            for (c = M[$a(a.id, b)]; c; c = c.ea) {
              var d = c.name;
              if (c.parent.id === a.id && d === b) return c;
            }
            return a.N.fa(a, b);
          }
          function Oa(a, b, c, d) {
            a = new Ya(a, b, c, d);
            b = $a(a.parent.id, a.name);
            a.ea = M[b];
            return M[b] = a;
          }
          function J(a) {
            return 16384 === (a & 61440);
          }
          function ab(a) {
            var b = ["r", "w", "rw"][a & 3];
            a & 512 && (b += "w");
            return b;
          }
          function P(a, b) {
            if (Va) return 0;
            if (!b.includes("r") || a.mode & 292) {
              if (b.includes("w") && !(a.mode & 146) || b.includes("x") && !(a.mode & 73)) return 2;
            } else return 2;
            return 0;
          }
          function bb(a, b) {
            if (!J(a.mode)) return 54;
            try {
              return K(a, b), 20;
            } catch (c) {
            }
            return P(a, "wx");
          }
          function cb(a, b, c) {
            try {
              var d = K(a, b);
            } catch (e) {
              return e.U;
            }
            if (a = P(a, "wx")) return a;
            if (c) {
              if (!J(d.mode)) return 54;
              if (d === d.parent || "/" === Za(d)) return 10;
            } else if (J(d.mode)) return 31;
            return 0;
          }
          function Q(a) {
            a = L[a];
            if (!a) throw new H(8);
            return a;
          }
          function db(a, b = -1) {
            a = Object.assign(new Xa(), a);
            if (-1 == b) a: {
              for (b = 0; 4096 >= b; b++) if (!L[b]) break a;
              throw new H(33);
            }
            a.W = b;
            return L[b] = a;
          }
          function eb(a, b = -1) {
            a = db(a, b);
            a.O?.Sa?.(a);
            return a;
          }
          function fb(a, b) {
            var c = void 0, d = c ? null : a;
            c ??= a.N.Z;
            if (!c) throw new H(63);
            c(d, b);
          }
          var Na = { open(a) {
            a.O = Sa[a.node.ka].O;
            a.O.open?.(a);
          }, X() {
            throw new H(70);
          } };
          function Ja(a, b) {
            Sa[a] = { O: b };
          }
          function gb(a, b) {
            var c = "/" === b;
            if (c && Ra) throw new H(10);
            if (!c && b) {
              var d = O(b, { pa: false });
              b = d.path;
              d = d.node;
              if (d.da) throw new H(10);
              if (!J(d.mode)) throw new H(54);
            }
            b = { type: a, Xa: {}, ya: b, Ga: [] };
            a = a.$(b);
            a.$ = b;
            b.root = a;
            c ? Ra = a : d && (d.da = b, d.$ && d.$.Ga.push(b));
          }
          function hb(a, b, c) {
            var d = O(a, { parent: true }).node;
            a = G(a);
            if (!a) throw new H(28);
            if ("." === a || ".." === a) throw new H(20);
            var e = bb(d, a);
            if (e) throw new H(e);
            if (!d.N.ja) throw new H(63);
            return d.N.ja(d, a, b, c);
          }
          function R(a) {
            return hb(a, 16895, 0);
          }
          function ib(a, b, c) {
            "undefined" == typeof c && (c = b, b = 438);
            hb(a, b | 8192, c);
          }
          function jb(a, b) {
            if (!Da(a)) throw new H(44);
            var c = O(b, { parent: true }).node;
            if (!c) throw new H(44);
            b = G(b);
            var d = bb(c, b);
            if (d) throw new H(d);
            if (!c.N.ma) throw new H(63);
            c.N.ma(c, b, a);
          }
          function kb(a, b, c = 438) {
            if ("" === a) throw new H(44);
            if ("string" == typeof b) {
              var d = { r: 0, "r+": 2, w: 577, "w+": 578, a: 1089, "a+": 1090 }[b];
              if ("undefined" == typeof d) throw Error(`Unknown file open mode: ${b}`);
              b = d;
            }
            c = b & 64 ? c & 4095 | 32768 : 0;
            if ("object" == typeof a) d = a;
            else {
              var e = a.endsWith("/");
              a = O(a, { oa: !(b & 131072), Ha: true });
              d = a.node;
              a = a.path;
            }
            var f = false;
            if (b & 64) if (d) {
              if (b & 128) throw new H(20);
            } else {
              if (e) throw new H(31);
              d = hb(a, c | 511, 0);
              f = true;
            }
            if (!d) throw new H(44);
            8192 === (d.mode & 61440) && (b &= -513);
            if (b & 65536 && !J(d.mode)) throw new H(54);
            if (!f && (e = d ? 40960 === (d.mode & 61440) ? 32 : J(d.mode) && ("r" !== ab(b) || b & 576) ? 31 : P(d, ab(b)) : 44)) throw new H(e);
            if (b & 512 && !f) {
              e = d;
              e = "string" == typeof e ? O(e, { oa: true }).node : e;
              if (J(e.mode)) throw new H(31);
              if (32768 !== (e.mode & 61440)) throw new H(28);
              var k = P(e, "w");
              if (k) throw new H(k);
              fb(e, { size: 0, timestamp: Date.now() });
            }
            b &= -131713;
            e = db({ node: d, path: Za(d), flags: b, seekable: true, position: 0, O: d.O, Ia: [], error: false });
            e.O.open && e.O.open(e);
            f && (c &= 511, d = "string" == typeof d ? O(d, { oa: true }).node : d, fb(d, {
              mode: c & 4095 | d.mode & -4096,
              T: Date.now(),
              Ra: void 0
            }));
            !g.logReadFiles || b & 1 || a in Wa || (Wa[a] = 1);
            return e;
          }
          function lb(a) {
            if (null === a.W) throw new H(8);
            a.qa && (a.qa = null);
            try {
              a.O.close && a.O.close(a);
            } catch (b) {
              throw b;
            } finally {
              L[a.W] = null;
            }
            a.W = null;
          }
          function mb(a, b, c) {
            if (null === a.W) throw new H(8);
            if (!a.seekable || !a.O.X) throw new H(70);
            if (0 != c && 1 != c && 2 != c) throw new H(28);
            a.position = a.O.X(a, b, c);
            a.Ia = [];
          }
          function S(a, b, c) {
            a = za("/dev/" + a);
            var d = Qa(!!b, !!c);
            S.wa ?? (S.wa = 64);
            var e = S.wa++ << 8 | 0;
            Ja(e, { open(f) {
              f.seekable = false;
            }, close() {
              c?.buffer?.length && c(10);
            }, read(f, k, p, q) {
              for (var m = 0, w = 0; w < q; w++) {
                try {
                  var r = b();
                } catch (y) {
                  throw new H(29);
                }
                if (void 0 === r && 0 === m) throw new H(6);
                if (null === r || void 0 === r) break;
                m++;
                k[p + w] = r;
              }
              m && (f.node.ca = Date.now());
              return m;
            }, write(f, k, p, q) {
              for (var m = 0; m < q; m++) try {
                c(k[p + m]);
              } catch (w) {
                throw new H(29);
              }
              q && (f.node.V = f.node.T = Date.now());
              return m;
            } });
            ib(a, d, e);
          }
          var T = {};
          function nb(a, b) {
            if ("/" === b.charAt(0)) return b;
            a = -100 === a ? "/" : Q(a).path;
            if (0 == b.length) throw new H(44);
            return a + "/" + b;
          }
          var U = void 0, Y = () => {
            var a = x[+U >> 2];
            U += 4;
            return a;
          };
          M = Array(4096);
          gb(I, "/");
          R("/tmp");
          R("/home");
          R("/home/web_user");
          (function() {
            R("/dev");
            Ja(259, { read: () => 0, write: (d, e, f, k) => k, X: () => 0 });
            ib("/dev/null", 259);
            Ia(1280, La);
            Ia(1536, Ma);
            ib("/dev/tty", 1280);
            ib("/dev/tty1", 1536);
            var a = new Uint8Array(1024), b = 0, c = () => {
              0 === b && (Ca(a), b = a.byteLength);
              return a[--b];
            };
            S("random", c);
            S("urandom", c);
            R("/dev/shm");
            R("/dev/shm/tmp");
          })();
          (function() {
            R("/proc");
            var a = R("/proc/self");
            R("/proc/self/fd");
            gb({ $() {
              var b = Oa(a, "fd", 16895, 73);
              b.O = { X: I.O.X };
              b.N = { fa(c, d) {
                c = +d;
                var e = Q(c);
                c = { parent: null, $: { ya: "fake" }, N: { ga: () => e.path }, id: c + 1 };
                return c.parent = c;
              }, sa() {
                return Array.from(L.entries()).filter(([, c]) => c).map(([c]) => c.toString());
              } };
              return b;
            } }, "/proc/self/fd");
          })();
          I.ua = new H(44);
          I.ua.stack = "<generic error, no stack>";
          g.wasmMemory ? n = g.wasmMemory : n = new WebAssembly.Memory({ initial: (g.INITIAL_MEMORY || 16777216) / 65536, maximum: 32768 });
          ma();
          g.print && (ha = g.print);
          g.printErr && (h = g.printErr);
          g.wasmBinary && (l = g.wasmBinary);
          g.stackSave = () => ob();
          g.stackRestore = (a) => pb(a);
          g.stackAlloc = (a) => qb(a);
          g.getValue = function(a, b = "i8") {
            b.endsWith("*") && (b = "*");
            switch (b) {
              case "i1":
                return t[a];
              case "i8":
                return t[a];
              case "i16":
                return v[a >> 1];
              case "i32":
                return x[a >> 2];
              case "i64":
                return A[a >> 3];
              case "float":
                return ja[a >> 2];
              case "double":
                return ka[a >> 3];
              case "*":
                return z[a >> 2];
              default:
                E(`invalid type for getValue: ${b}`);
            }
          };
          g.stringToUTF8 = (a, b, c) => Ga(a, u, b, c);
          g.lengthBytesUTF8 = Fa;
          var ub = { r: (a, b, c, d) => E(`Assertion failed: ${a ? F(u, a) : ""}, at: ` + [b ? b ? F(u, b) : "" : "unknown filename", c, d ? d ? F(u, d) : "" : "unknown function"]), o: function(a, b) {
            try {
              var c = Q(a);
              if (c.W === b) return -28;
              if (0 > b || 4096 <= b) return -8;
              var d = L[b];
              d && lb(d);
              return eb(c, b).W;
            } catch (e) {
              if ("undefined" == typeof T || "ErrnoError" !== e.name) throw e;
              return -e.U;
            }
          }, b: function(a, b, c) {
            U = c;
            try {
              var d = Q(a);
              switch (b) {
                case 0:
                  var e = Y();
                  if (0 > e) break;
                  for (; L[e]; ) e++;
                  return eb(d, e).W;
                case 1:
                case 2:
                  return 0;
                case 3:
                  return d.flags;
                case 4:
                  return e = Y(), d.flags |= e, 0;
                case 12:
                  return e = Y(), v[e + 0 >> 1] = 2, 0;
                case 13:
                case 14:
                  return 0;
              }
              return -28;
            } catch (f) {
              if ("undefined" == typeof T || "ErrnoError" !== f.name) throw f;
              return -f.U;
            }
          }, f: function(a, b, c) {
            U = c;
            try {
              var d = Q(a);
              switch (b) {
                case 21509:
                  return d.R ? 0 : -59;
                case 21505:
                  if (!d.R) return -59;
                  if (d.R.aa.Da) {
                    a = [3, 28, 127, 21, 4, 0, 1, 0, 17, 19, 26, 0, 18, 15, 23, 22, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
                    var e = Y();
                    x[e >> 2] = 25856;
                    x[e + 4 >> 2] = 5;
                    x[e + 8 >> 2] = 191;
                    x[e + 12 >> 2] = 35387;
                    for (var f = 0; 32 > f; f++) t[e + f + 17] = a[f] || 0;
                  }
                  return 0;
                case 21510:
                case 21511:
                case 21512:
                  return d.R ? 0 : -59;
                case 21506:
                case 21507:
                case 21508:
                  if (!d.R) return -59;
                  if (d.R.aa.Ea) for (e = Y(), a = [], f = 0; 32 > f; f++) a.push(t[e + f + 17]);
                  return 0;
                case 21519:
                  if (!d.R) return -59;
                  e = Y();
                  return x[e >> 2] = 0;
                case 21520:
                  return d.R ? -28 : -59;
                case 21531:
                  e = Y();
                  if (!d.O.Ca) throw new H(59);
                  return d.O.Ca(d, b, e);
                case 21523:
                  if (!d.R) return -59;
                  d.R.aa.Fa && (f = [24, 80], e = Y(), v[e >> 1] = f[0], v[e + 2 >> 1] = f[1]);
                  return 0;
                case 21524:
                  return d.R ? 0 : -59;
                case 21515:
                  return d.R ? 0 : -59;
                default:
                  return -28;
              }
            } catch (k) {
              if ("undefined" == typeof T || "ErrnoError" !== k.name) throw k;
              return -k.U;
            }
          }, d: function(a, b, c, d) {
            U = d;
            try {
              b = b ? F(u, b) : "";
              b = nb(a, b);
              var e = d ? Y() : 0;
              return kb(b, c, e).W;
            } catch (f) {
              if ("undefined" == typeof T || "ErrnoError" !== f.name) throw f;
              return -f.U;
            }
          }, m: function(a, b, c) {
            try {
              b = b ? F(u, b) : "";
              b = nb(a, b);
              if (c) if (512 === c) {
                var d = b, e = O(d, { parent: true }).node, f = G(d), k = K(e, f), p = cb(e, f, true);
                if (p) throw new H(p);
                if (!e.N.la) throw new H(63);
                if (k.da) throw new H(10);
                e.N.la(e, f);
                Pa(k);
              } else return -28;
              else {
                e = b;
                d = O(e, { parent: true }).node;
                if (!d) throw new H(44);
                var q = G(e), m = K(d, q), w = cb(d, q, false);
                if (w) throw new H(w);
                if (!d.N.na) throw new H(63);
                if (m.da) throw new H(10);
                d.N.na(d, q);
                Pa(m);
              }
              return 0;
            } catch (r) {
              if ("undefined" == typeof T || "ErrnoError" !== r.name) throw r;
              return -r.U;
            }
          }, i: () => E(""), h: function(a, b, c) {
            if (!(0 <= a && 3 >= a)) return 28;
            A[c >> 3] = BigInt(Math.round(1e6 * (0 === a ? Date.now() : performance.now())));
            return 0;
          }, g: () => Date.now(), l: (a) => {
            var b = u.length;
            a >>>= 0;
            if (2147483648 < a) return false;
            for (var c = 1; 4 >= c; c *= 2) {
              var d = b * (1 + 0.2 / c);
              d = Math.min(d, a + 100663296);
              a: {
                d = (Math.min(2147483648, 65536 * Math.ceil(Math.max(a, d) / 65536)) - n.buffer.byteLength + 65535) / 65536 | 0;
                try {
                  n.grow(d);
                  ma();
                  var e = 1;
                  break a;
                } catch (f) {
                }
                e = void 0;
              }
              if (e) return true;
            }
            return false;
          }, c: function(a) {
            try {
              var b = Q(a);
              lb(b);
              return 0;
            } catch (c) {
              if ("undefined" == typeof T || "ErrnoError" !== c.name) throw c;
              return c.U;
            }
          }, p: function(a, b, c, d) {
            try {
              a: {
                var e = Q(a);
                a = b;
                for (var f, k = b = 0; k < c; k++) {
                  var p = z[a >> 2], q = z[a + 4 >> 2];
                  a += 8;
                  var m = e, w = p, r = q, y = f, qa = t;
                  if (0 > r || 0 > y) throw new H(28);
                  if (null === m.W) throw new H(8);
                  if (1 === (m.flags & 2097155)) throw new H(8);
                  if (J(m.node.mode)) throw new H(31);
                  if (!m.O.read) throw new H(28);
                  var V = "undefined" != typeof y;
                  if (!V) y = m.position;
                  else if (!m.seekable) throw new H(70);
                  var W = m.O.read(m, qa, w, r, y);
                  V || (m.position += W);
                  var D = W;
                  if (0 > D) {
                    var X = -1;
                    break a;
                  }
                  b += D;
                  if (D < q) break;
                  "undefined" != typeof f && (f += D);
                }
                X = b;
              }
              z[d >> 2] = X;
              return 0;
            } catch (N) {
              if ("undefined" == typeof T || "ErrnoError" !== N.name) throw N;
              return N.U;
            }
          }, n: function(a, b, c, d) {
            b = -9007199254740992 > b || 9007199254740992 < b ? NaN : Number(b);
            try {
              if (isNaN(b)) return 61;
              var e = Q(a);
              mb(e, b, c);
              A[d >> 3] = BigInt(e.position);
              e.qa && 0 === b && 0 === c && (e.qa = null);
              return 0;
            } catch (f) {
              if ("undefined" == typeof T || "ErrnoError" !== f.name) throw f;
              return f.U;
            }
          }, e: function(a, b, c, d) {
            try {
              a: {
                var e = Q(a);
                a = b;
                for (var f, k = b = 0; k < c; k++) {
                  var p = z[a >> 2], q = z[a + 4 >> 2];
                  a += 8;
                  var m = e, w = p, r = q, y = f, qa = t;
                  if (0 > r || 0 > y) throw new H(28);
                  if (null === m.W) throw new H(8);
                  if (0 === (m.flags & 2097155)) throw new H(8);
                  if (J(m.node.mode)) throw new H(31);
                  if (!m.O.write) throw new H(28);
                  m.seekable && m.flags & 1024 && mb(m, 0, 2);
                  var V = "undefined" != typeof y;
                  if (!V) y = m.position;
                  else if (!m.seekable) throw new H(70);
                  var W = m.O.write(m, qa, w, r, y, void 0);
                  V || (m.position += W);
                  var D = W;
                  if (0 > D) {
                    var X = -1;
                    break a;
                  }
                  b += D;
                  if (D < q) break;
                  "undefined" != typeof f && (f += D);
                }
                X = b;
              }
              z[d >> 2] = X;
              return 0;
            } catch (N) {
              if ("undefined" == typeof T || "ErrnoError" !== N.name) throw N;
              return N.U;
            }
          }, a: n, j: function(a, b, c) {
            try {
              g.handleDataReader(a, b, c);
            } catch (d) {
              console.warn(d);
            }
          }, q: function(a, b, c) {
            g.handleLogHandler(a, b ? F(u, b) : "", c);
          }, k: function(a, b, c) {
            try {
              const d = g.handleScriptReader(a, b, c ? F(u, c) : "");
              if (d) {
                const e = Fa(d), f = rb(e + 1);
                Ga(d, u, f, e + 1);
                try {
                  return sb(b, f, e, c);
                } finally {
                  tb(f);
                }
              }
              return 0;
            } catch (d) {
              return console.warn(d), 0;
            }
          } }, Z = await (async function() {
            function a(d) {
              Z = d.exports;
              B--;
              g.monitorRunDependencies?.(B);
              0 == B && C && (d = C, C = null, d());
              return Z;
            }
            B++;
            g.monitorRunDependencies?.(B);
            var b = { a: ub };
            if (g.instantiateWasm) return new Promise((d) => {
              g.instantiateWasm(b, (e, f) => {
                d(a(e, f));
              });
            });
            oa ??= g.locateFile ? g.locateFile ? g.locateFile("ocgcore.sync.wasm", ea) : ea + "ocgcore.sync.wasm" : new URL("ocgcore.sync.wasm", import_meta.url).href;
            try {
              var c = await sa(b);
              return a(c.instance);
            } catch (d) {
              return ba(d), Promise.reject(d);
            }
          })(), tb = g._free = Z.t;
          g.__Z21ocgcore_lua_api_checkPvPKc = Z.u;
          g._ocgapiGetVersion = Z.v;
          g._ocgapiCreateDuel = Z.w;
          g._ocgapiDestroyDuel = Z.x;
          g._ocgapiDuelNewCard = Z.y;
          g._ocgapiStartDuel = Z.z;
          g._ocgapiDuelProcess = Z.A;
          g._ocgapiDuelGetMessage = Z.B;
          g._ocgapiDuelSetResponse = Z.C;
          var sb = g._ocgapiLoadScript = Z.D;
          g._ocgapiDuelQueryCount = Z.E;
          g._ocgapiDuelQuery = Z.F;
          g._ocgapiDuelQueryLocation = Z.G;
          g._ocgapiDuelQueryField = Z.H;
          var rb = g._malloc = Z.I, na = Z.J, pb = Z.K, qb = Z.L, ob = Z.M;
          function vb() {
            function a() {
              g.calledRun = true;
              if (!ia) {
                la = true;
                if (!g.noFSInit && !Ua) {
                  var b, c;
                  Ua = true;
                  b ??= g.stdin;
                  c ??= g.stdout;
                  d ??= g.stderr;
                  b ? S("stdin", b) : jb("/dev/tty", "/dev/stdin");
                  c ? S("stdout", null, c) : jb("/dev/tty", "/dev/stdout");
                  d ? S("stderr", null, d) : jb("/dev/tty1", "/dev/stderr");
                  kb("/dev/stdin", 0);
                  kb("/dev/stdout", 1);
                  kb("/dev/stderr", 1);
                }
                Z.s();
                Va = false;
                aa(g);
                g.onRuntimeInitialized?.();
                if (g.postRun) for ("function" == typeof g.postRun && (g.postRun = [g.postRun]); g.postRun.length; ) {
                  var d = g.postRun.shift();
                  ua.push(d);
                }
                ta(ua);
              }
            }
            if (0 < B) C = vb;
            else {
              if (g.preRun) for ("function" == typeof g.preRun && (g.preRun = [g.preRun]); g.preRun.length; ) wa();
              ta(va);
              0 < B ? C = vb : g.setStatus ? (g.setStatus("Running..."), setTimeout(() => {
                setTimeout(() => g.setStatus(""), 1);
                a();
              }, 1)) : a();
            }
          }
          if (g.preInit) for ("function" == typeof g.preInit && (g.preInit = [g.preInit]); 0 < g.preInit.length; ) g.preInit.shift()();
          vb();
          moduleRtn = ca;
          return moduleRtn;
        });
      })();
      ocgcore_sync_default = Module;
    }
  });

  // src/vendor/ocgcore/sdk/src/index.ts
  var src_exports = {};
  __export(src_exports, {
    OcgAttribute: () => OcgAttribute,
    OcgCardHintType: () => OcgCardHintType,
    OcgCoreInternal: () => OcgCoreInternal,
    OcgDuelMode: () => OcgDuelMode,
    OcgEffectClientMode: () => OcgEffectClientMode,
    OcgHintTiming: () => OcgHintTiming,
    OcgHintType: () => OcgHintType,
    OcgLinkMarker: () => OcgLinkMarker,
    OcgLocation: () => OcgLocation,
    OcgLogType: () => OcgLogType,
    OcgMessageType: () => OcgMessageType,
    OcgOpCode: () => OcgOpCode,
    OcgPhase: () => OcgPhase,
    OcgPlayerHintType: () => OcgPlayerHintType,
    OcgPosition: () => OcgPosition,
    OcgProcessResult: () => OcgProcessResult,
    OcgQueryFlags: () => OcgQueryFlags,
    OcgRPS: () => OcgRPS,
    OcgRace: () => OcgRace,
    OcgResponseType: () => OcgResponseType,
    OcgScope: () => OcgScope,
    OcgType: () => OcgType,
    SelectBattleCMDAction: () => SelectBattleCMDAction,
    SelectIdleCMDAction: () => SelectIdleCMDAction,
    cardMatchesOpcode: () => cardMatchesOpcode,
    default: () => createCore,
    ocgAttributeParse: () => ocgAttributeParse,
    ocgAttributeString: () => ocgAttributeString,
    ocgCardHintTypeStrings: () => ocgCardHintTypeStrings,
    ocgDuelModeParse: () => ocgDuelModeParse,
    ocgDuelModeString: () => ocgDuelModeString,
    ocgEffectClientModeStrings: () => ocgEffectClientModeStrings,
    ocgHintString: () => ocgHintString,
    ocgHintTimingParse: () => ocgHintTimingParse,
    ocgHintTimingString: () => ocgHintTimingString,
    ocgLinkMarkerParse: () => ocgLinkMarkerParse,
    ocgLinkMarkerString: () => ocgLinkMarkerString,
    ocgLocationString: () => ocgLocationString,
    ocgLogTypeString: () => ocgLogTypeString,
    ocgMessageTypeStrings: () => ocgMessageTypeStrings,
    ocgOpCodeString: () => ocgOpCodeString,
    ocgPhaseString: () => ocgPhaseString,
    ocgPlayerHintTypeStrings: () => ocgPlayerHintTypeStrings,
    ocgPositionParse: () => ocgPositionParse,
    ocgPositionString: () => ocgPositionString,
    ocgProcessResultString: () => ocgProcessResultString,
    ocgQueryFlagsString: () => ocgQueryFlagsString,
    ocgRPSString: () => ocgRPSString,
    ocgRaceParse: () => ocgRaceParse,
    ocgRaceString: () => ocgRaceString,
    ocgScopeString: () => ocgScopeString,
    ocgTypeParse: () => ocgTypeParse,
    ocgTypeString: () => ocgTypeString,
    responseTypeStrings: () => responseTypeStrings,
    selectBattleCMDActionStrings: () => selectBattleCMDActionStrings,
    selectIdleCMDActionStrings: () => selectIdleCMDActionStrings
  });

  // src/vendor/ocgcore/sdk/src/data.ts
  function writeCardData(view, data) {
    view.setUint32(0, data.code ?? 0, true);
    view.setUint32(4, data.alias ?? 0, true);
    if (data.ptrSize === 4) {
      view.setUint32(8, data.setcodes ?? 0, true);
      view.setUint32(12, data.type ?? 0, true);
      view.setUint32(16, data.level ?? 0, true);
      view.setUint32(20, data.attribute ?? 0, true);
      view.setBigUint64(24, data.race ?? 0n, true);
      view.setInt32(32, data.attack ?? 0, true);
      view.setInt32(36, data.defense ?? 0, true);
      view.setUint32(40, data.lscale ?? 0, true);
      view.setUint32(44, data.rscale ?? 0, true);
      view.setUint32(48, data.link_marker ?? 0, true);
    } else {
      view.setBigUint64(8, data.setcodes ?? 0n, true);
      view.setUint32(16, data.type ?? 0, true);
      view.setUint32(20, data.level ?? 0, true);
      view.setUint32(24, data.attribute ?? 0, true);
      view.setBigUint64(32, data.race ?? 0n, true);
      view.setInt32(40, data.attack ?? 0, true);
      view.setInt32(44, data.defense ?? 0, true);
      view.setUint32(48, data.lscale ?? 0, true);
      view.setUint32(52, data.rscale ?? 0, true);
      view.setUint32(56, data.link_marker ?? 0, true);
    }
  }
  function writeDuelOptions(view, options) {
    view.setBigUint64(0, options.seed[0], true);
    view.setBigUint64(8, options.seed[1], true);
    view.setBigUint64(16, options.seed[2], true);
    view.setBigUint64(24, options.seed[3], true);
    view.setBigUint64(32, options.flags, true);
    view.setUint32(40, options.team1.startingLP, true);
    view.setUint32(44, options.team1.startingDrawCount, true);
    view.setUint32(48, options.team1.drawCountPerTurn, true);
    view.setUint32(52, options.team2.startingLP, true);
    view.setUint32(56, options.team2.startingDrawCount, true);
    view.setUint32(60, options.team2.drawCountPerTurn, true);
    if (options.ptrSize === 4) {
      view.setUint32(64, options.cardReader, true);
      view.setUint32(68, options.cardReaderPayload, true);
      view.setUint32(72, options.scriptReader, true);
      view.setUint32(76, options.scriptReaderPayload, true);
      view.setUint32(80, options.errorHandler, true);
      view.setUint32(84, options.errorHandlerPayload, true);
      view.setUint32(88, options.cardReaderDone, true);
      view.setUint32(92, options.cardReaderDonePayload, true);
      view.setUint8(96, options.enableUnsafeLibraries ? 1 : 0);
    } else {
      view.setBigUint64(64, options.cardReader, true);
      view.setBigUint64(72, options.cardReaderPayload, true);
      view.setBigUint64(80, options.scriptReader, true);
      view.setBigUint64(88, options.scriptReaderPayload, true);
      view.setBigUint64(96, options.errorHandler, true);
      view.setBigUint64(104, options.errorHandlerPayload, true);
      view.setBigUint64(112, options.cardReaderDone, true);
      view.setBigUint64(120, options.cardReaderDonePayload, true);
      view.setUint8(128, options.enableUnsafeLibraries ? 1 : 0);
    }
  }
  function writeNewCardInfo(view, data) {
    view.setUint8(0, data.team);
    view.setUint8(1, data.duelist);
    view.setUint32(4, data.code, true);
    view.setUint8(8, data.controller);
    view.setUint32(12, data.location, true);
    view.setUint32(16, data.sequence, true);
    view.setUint32(20, data.position, true);
  }

  // src/vendor/ocgcore/sdk/src/internal/buffer.ts
  var BufferReader = class _BufferReader {
    view;
    off;
    // static create(m: LibraryModule, ptr: number, len: number) {
    //   return new BufferReader(new DataView(m.HEAP8.buffer, ptr, len));
    // }
    static from(b) {
      return new _BufferReader(new DataView(b, 0, b.byteLength));
    }
    constructor(view, off) {
      this.view = view;
      this.off = off ?? 0;
    }
    get avail() {
      return this.view.byteLength - this.off;
    }
    reset() {
      this.off = 0;
    }
    sub(length) {
      if (this.avail < length) {
        throw new Error("eof");
      }
      const b = new _BufferReader(
        new DataView(this.view.buffer, this.view.byteOffset + this.off, length),
        0
      );
      this.off += length;
      return b;
    }
    bytes(length) {
      if (this.avail < length) {
        throw new Error("eof");
      }
      const bytes = this.view.buffer.slice(
        this.view.byteOffset + this.off,
        this.view.byteOffset + this.off + length
      );
      this.off += length;
      return new Uint8Array(bytes);
    }
    u8() {
      if (this.avail < 1) {
        throw new Error("eof");
      }
      const value = this.view.getUint8(this.off);
      this.off += 1;
      return value;
    }
    i8() {
      if (this.avail < 1) {
        throw new Error("eof");
      }
      const value = this.view.getInt8(this.off);
      this.off += 1;
      return value;
    }
    u16() {
      if (this.avail < 2) {
        throw new Error("eof");
      }
      const value = this.view.getUint16(this.off, true);
      this.off += 2;
      return value;
    }
    i16() {
      if (this.avail < 2) {
        throw new Error("eof");
      }
      const value = this.view.getInt16(this.off, true);
      this.off += 2;
      return value;
    }
    u32() {
      if (this.avail < 4) {
        throw new Error("eof");
      }
      const value = this.view.getUint32(this.off, true);
      this.off += 4;
      return value;
    }
    i32() {
      if (this.avail < 4) {
        throw new Error("eof");
      }
      const value = this.view.getInt32(this.off, true);
      this.off += 4;
      return value;
    }
    u64() {
      if (this.avail < 8) {
        throw new Error("eof");
      }
      const value = this.view.getBigUint64(this.off, true);
      this.off += 8;
      return value;
    }
    i64() {
      if (this.avail < 8) {
        throw new Error("eof");
      }
      const value = this.view.getBigInt64(this.off, true);
      this.off += 8;
      return value;
    }
  };
  var BufferWriter = class {
    buffer;
    view;
    off;
    aligned;
    constructor(length = 64, aligned = false) {
      this.buffer = new Uint8Array(length);
      this.view = new DataView(this.buffer.buffer);
      this.off = 0;
      this.aligned = aligned;
    }
    get(alignment = 0) {
      if (alignment > 0) this.align(alignment);
      return this.buffer.slice(0, this.off);
    }
    align(size) {
      const amount = (size - this.off % size) % size;
      this.grow(amount);
      this.off += amount;
    }
    grow(toAdd) {
      if (this.off + toAdd <= this.buffer.byteLength) {
        return;
      }
      const newBuffer = new Uint8Array(this.buffer.byteLength * 2);
      newBuffer.set(this.buffer, 0);
      this.buffer = newBuffer;
      this.view = new DataView(this.buffer.buffer);
    }
    bytes(bytes) {
      if (bytes instanceof ArrayBuffer) {
        this.grow(bytes.byteLength);
        this.buffer.set(new Uint8Array(bytes), this.off);
        this.off += bytes.byteLength;
      } else {
        this.grow(bytes.length);
        this.buffer.set(bytes, this.off);
        this.off += bytes.length;
      }
    }
    u8(value) {
      this.grow(1);
      this.view.setUint8(this.off, value);
      this.off += 1;
      return this;
    }
    i8(value) {
      this.grow(1);
      this.view.setInt8(this.off, value);
      this.off += 1;
      return this;
    }
    u16(value) {
      if (this.aligned) this.align(2);
      this.grow(2);
      this.view.setUint16(this.off, value, true);
      this.off += 2;
      return this;
    }
    i16(value) {
      if (this.aligned) this.align(2);
      this.grow(2);
      this.view.setInt16(this.off, value, true);
      this.off += 2;
      return this;
    }
    u32(value) {
      if (this.aligned) this.align(4);
      this.grow(4);
      this.view.setUint32(this.off, value, true);
      this.off += 4;
      return this;
    }
    i32(value) {
      if (this.aligned) this.align(4);
      this.grow(4);
      this.view.setInt32(this.off, value, true);
      this.off += 4;
      return this;
    }
    u64(value) {
      if (this.aligned) this.align(8);
      this.grow(8);
      this.view.setBigUint64(this.off, value, true);
      this.off += 8;
      return this;
    }
    i64(value) {
      if (this.aligned) this.align(8);
      this.grow(8);
      this.view.setBigInt64(this.off, value, true);
      this.off += 8;
      return this;
    }
  };

  // src/vendor/ocgcore/sdk/src/type_core.ts
  var OcgProcessResult = {
    /**
     * Duel ended, you can't no longer call {@link OcgCore#duelProcess}.
     */
    END: 0,
    /**
     * Waiting for a player action, provide a response with {@link OcgCore#duelSetResponse}
     * before calling {@link OcgCore#duelProcess} again.
     */
    WAITING: 1,
    /**
     * Intermidate processing step, you should call {@link OcgCore#duelProcess} again.
     */
    CONTINUE: 2
  };
  var OcgPosition = {
    /** FACEUP_ATTACK */
    FACEUP_ATTACK: 1,
    /** FACEDOWN_ATTACK */
    FACEDOWN_ATTACK: 2,
    /** FACEUP_DEFENSE */
    FACEUP_DEFENSE: 4,
    /** FACEDOWN_DEFENSE */
    FACEDOWN_DEFENSE: 8,
    /** FACEUP_ATTACK | FACEUP_DEFENSE */
    FACEUP: 5,
    /** FACEDOWN_ATTACK | FACEDOWN_DEFENSE */
    FACEDOWN: 10,
    /** FACEUP_ATTACK | FACEDOWN_ATTACK */
    ATTACK: 3,
    /** FACEUP_DEFENSE | FACEDOWN_DEFENSE */
    DEFENSE: 12
  };
  var ocgPositionMapElements = [
    OcgPosition.FACEUP_ATTACK,
    OcgPosition.FACEDOWN_ATTACK,
    OcgPosition.FACEUP_DEFENSE,
    OcgPosition.FACEDOWN_DEFENSE
  ];
  function ocgPositionParse(positionMask) {
    return ocgPositionMapElements.filter((x) => positionMask & x);
  }
  var OcgLocation = {
    /** Main deck. */
    DECK: 1,
    /** Hand. */
    HAND: 2,
    /** Monster zone. */
    MZONE: 4,
    /** Spell/Trap zone. */
    SZONE: 8,
    /** Graveyard. */
    GRAVE: 16,
    /** Banished (removed from play). */
    REMOVED: 32,
    /** Extra deck. */
    EXTRA: 64,
    /** Xyz material. */
    OVERLAY: 128,
    /** Field spell zone. */
    FZONE: 256,
    /** Pendulum zone. */
    PZONE: 512,
    /** Onfield mask. */
    ONFIELD: 12,
    /** All possible locations mask. */
    ALL: 1023
  };
  var OcgType = {
    /** Monster. */
    MONSTER: 1,
    /** Spell. */
    SPELL: 2,
    /** Trap. */
    TRAP: 4,
    /** Normal monster. */
    NORMAL: 16,
    /** Effect monster. */
    EFFECT: 32,
    /** Fusion monster. */
    FUSION: 64,
    /** Ritual monster. */
    RITUAL: 128,
    /** Trap monster trap. */
    TRAPMONSTER: 256,
    /** Spirit monster. */
    SPIRIT: 512,
    /** Union monster. */
    UNION: 1024,
    /** Gemini monster. */
    GEMINI: 2048,
    /** Tuner monster. */
    TUNER: 4096,
    /** Synchro monster. */
    SYNCHRO: 8192,
    /** Token monster. */
    TOKEN: 16384,
    /** Maximum monster. */
    MAXIMUM: 32768,
    /** Quickplay spell. */
    QUICKPLAY: 65536,
    /** Continuous spell or trap. */
    CONTINUOUS: 131072,
    /** Equip spell. */
    EQUIP: 262144,
    /** Field spell. */
    FIELD: 524288,
    /** Counter trap. */
    COUNTER: 1048576,
    /** Flip monster. */
    FLIP: 2097152,
    /** Toon monster. */
    TOON: 4194304,
    /** Xyz monster. */
    XYZ: 8388608,
    /** Pendulum monster. */
    PENDULUM: 16777216,
    /** Special summonable monster. */
    SPSUMMON: 33554432,
    /** Link monster. */
    LINK: 67108864
  };
  var ocgTypeMapElements = Object.values(OcgType);
  function ocgTypeParse(type) {
    return ocgTypeMapElements.filter((x) => type & x);
  }
  var OcgAttribute = {
    /** Earth. */
    EARTH: 1,
    /** Water. */
    WATER: 2,
    /** Fire. */
    FIRE: 4,
    /** Wind. */
    WIND: 8,
    /** Light. */
    LIGHT: 16,
    /** Dark. */
    DARK: 32,
    /** Divine. */
    DIVINE: 64
  };
  var ocgAttributeMapElements = Object.values(OcgAttribute);
  function ocgAttributeParse(attribute) {
    return ocgAttributeMapElements.filter((x) => attribute & x);
  }
  var OcgRace = {
    /** Warrior. */
    WARRIOR: 0x1n,
    /** Spellcaster. */
    SPELLCASTER: 0x2n,
    /** Fairy. */
    FAIRY: 0x4n,
    /** Fiend. */
    FIEND: 0x8n,
    /** Zombie. */
    ZOMBIE: 0x10n,
    /** Machine. */
    MACHINE: 0x20n,
    /** Aqua. */
    AQUA: 0x40n,
    /** Pyro. */
    PYRO: 0x80n,
    /** Rock. */
    ROCK: 0x100n,
    /** Winged beast. */
    WINGEDBEAST: 0x200n,
    /** Plant. */
    PLANT: 0x400n,
    /** Insect. */
    INSECT: 0x800n,
    /** Thunder. */
    THUNDER: 0x1000n,
    /** Dragon. */
    DRAGON: 0x2000n,
    /** Beast. */
    BEAST: 0x4000n,
    /** Beast-warrior. */
    BEASTWARRIOR: 0x8000n,
    /** Dinosaur. */
    DINOSAUR: 0x10000n,
    /** Fish. */
    FISH: 0x20000n,
    /** Seaserpent. */
    SEASERPENT: 0x40000n,
    /** Reptile. */
    REPTILE: 0x80000n,
    /** Psychic. */
    PSYCHIC: 0x100000n,
    /** Divine. */
    DIVINE: 0x200000n,
    /** Creator god. */
    CREATORGOD: 0x400000n,
    /** Wyrm. */
    WYRM: 0x800000n,
    /** Cyberse. */
    CYBERSE: 0x1000000n,
    /** Illusion. */
    ILLUSION: 0x2000000n,
    /** Cyborg. */
    CYBORG: 0x4000000n,
    /** Magical knight. */
    MAGICALKNIGHT: 0x8000000n,
    /** High dragon. */
    HIGHDRAGON: 0x10000000n,
    /** Omega psychic. */
    OMEGAPSYCHIC: 0x20000000n,
    /** Celestial warrior. */
    CELESTIALWARRIOR: 0x40000000n,
    /** Galaxy. */
    GALAXY: 0x80000000n
  };
  var ocgRaceMapElements = Object.values(OcgRace);
  function ocgRaceParse(race) {
    return ocgRaceMapElements.filter((x) => race & x);
  }
  var OcgLinkMarker = {
    BOTTOM_LEFT: 1,
    BOTTOM: 2,
    BOTTOM_RIGHT: 4,
    LEFT: 8,
    RIGHT: 32,
    TOP_LEFT: 64,
    TOP: 128,
    TOP_RIGHT: 256
  };
  var ocgLinkMarkerMapElements = Object.values(OcgLinkMarker);
  function ocgLinkMarkerParse(marker) {
    return ocgLinkMarkerMapElements.filter((x) => marker & x);
  }
  var OcgRPS = {
    /** Scissors. */
    SCISSORS: 1,
    /** Rock. */
    ROCK: 2,
    /** Paper. */
    PAPER: 3
  };
  var duelModeBase = {
    /** @deprecated Unused. */
    TEST_MODE: 0x01n,
    /** Allow battle phase in the first turn. */
    ATTACK_FIRST_TURN: 0x02n,
    /** Continuous traps effects cannot be activated until the end of the chain they're flipped in. */
    USE_TRAPS_IN_NEW_CHAIN: 0x04n,
    /** After damage calculation substep actually separated sub steps. */
    SIX_STEP_BATLLE_STEP: 0x08n,
    /** Disable decks shuffling. */
    PSEUDO_SHUFFLE: 0x10n,
    /** Searching the deck doesn't require knowledge checking. */
    TRIGGER_WHEN_PRIVATE_KNOWLEDGE: 0x20n,
    /** Automate some responses with a simple AI. */
    SIMPLE_AI: 0x40n,
    /** Is tag duel. */
    RELAY: 0x80n,
    /** Master Rule 1 obsolete ignition effects. */
    OBSOLETE_IGNITION: 0x100n,
    /** Draw on the first turn. */
    FIRST_TURN_DRAW: 0x200n,
    /** Only allow a single face-up field spell. */
    ONE_FACEUP_FIELD: 0x400n,
    /** Enable pendulum zones. */
    PZONE: 0x800n,
    /** Pendulum zones are separated from S/T zones. */
    SEPARATE_PZONE: 0x1000n,
    /** Enable extra monster zone. */
    EMZONE: 0x2000n,
    /** Fusion, synchro and xyz from the extra deck can go into the main monster zones. */
    FSX_MMZONE: 0x4000n,
    /** Trap monsters do not take a spell/trap zone aswell as a main monster zone. */
    TRAP_MONSTERS_NOT_USE_ZONE: 0x8000n,
    /** Return to main deck or extra deck do not trigger "leaving the field" effects. */
    RETURN_TO_DECK_TRIGGERS: 0x10000n,
    /** Trigger effect cannot be activated if the card is moved to other place. */
    TRIGGER_ONLY_IN_LOCATION: 0x20000n,
    /** Negated summons and special summons count towards any limit. */
    SPSUMMON_ONCE_OLD_NEGATE: 0x40000n,
    /** Negated summons and special summons count towards any limit. */
    CANNOT_SUMMON_OATH_OLD: 0x80000n,
    /** Disable standby phase (rush duels). */
    NO_STANDBY_PHASE: 0x100000n,
    /** Disable main phase 2 (rush and speed duels). */
    NO_MAIN_PHASE_2: 0x200000n,
    /** Only 3 main monster zones and spell/trap zones (rush and speed duels). */
    THREE_COLUMNS_FIELD: 0x400000n,
    /** In draw phase draw until 5 cards in hand (rush duels). */
    DRAW_UNTIL_5: 0x800000n,
    /** Disable hand limit checks. */
    NO_HAND_LIMIT: 0x1000000n,
    /** Remove limit of 1 normal summon per turn (rush duels). */
    UNLIMITED_SUMMONS: 0x2000000n,
    /** Inverted quick effects priority (rush duels). */
    INVERTED_QUICK_PRIORITY: 0x4000000n,
    /** The to be equipped monster is not sent to the grave if the equip target is no longer valid (goat duels). */
    EQUIP_NOT_SENT_IF_MISSING_TARGET: 0x8000000n,
    /** If a 0 atk monster attacks a 0 atk monster, both get destroyed (goat duels). */
    ZERO_ATK_DESTROYED: 0x10000000n,
    /** Attack replays can be used later (goat duels). */
    STORE_ATTACK_REPLAYS: 0x20000000n,
    /** One chain per damage sub step (goat duels). */
    SINGLE_CHAIN_IN_DAMAGE_SUBSTEP: 0x40000000n,
    /** Cards can be repositioned if the control changed (goat duels). */
    CAN_REPOS_IF_NON_SUMPLAYER: 0x80000000n,
    /** TCG Simultaneous Effects Go On Chain for non public knowledge. */
    TCG_SEGOC_NONPUBLIC: 0x100000000n,
    /** TCG Simultaneous Effects Go On Chain. */
    TCG_SEGOC_FIRSTTRIGGER: 0x200000000n
  };
  var duelModeBase1 = {
    ...duelModeBase,
    /** Master Rule 1 ruleset. */
    MODE_MR1: duelModeBase.OBSOLETE_IGNITION | duelModeBase.FIRST_TURN_DRAW | duelModeBase.ONE_FACEUP_FIELD | duelModeBase.SPSUMMON_ONCE_OLD_NEGATE | duelModeBase.RETURN_TO_DECK_TRIGGERS | duelModeBase.CANNOT_SUMMON_OATH_OLD
  };
  var duelModeBase2 = {
    ...duelModeBase1,
    /** Speed duel ruleset. */
    MODE_SPEED: duelModeBase.THREE_COLUMNS_FIELD | duelModeBase.NO_MAIN_PHASE_2 | duelModeBase.TRIGGER_ONLY_IN_LOCATION,
    /** Rush duel ruleset. */
    MODE_RUSH: duelModeBase.THREE_COLUMNS_FIELD | duelModeBase.NO_MAIN_PHASE_2 | duelModeBase.NO_STANDBY_PHASE | duelModeBase.FIRST_TURN_DRAW | duelModeBase.INVERTED_QUICK_PRIORITY | duelModeBase.DRAW_UNTIL_5 | duelModeBase.NO_HAND_LIMIT | duelModeBase.UNLIMITED_SUMMONS | duelModeBase.TRIGGER_ONLY_IN_LOCATION,
    /** Goat ruleset. */
    MODE_GOAT: duelModeBase1.MODE_MR1 | duelModeBase.USE_TRAPS_IN_NEW_CHAIN | duelModeBase.SIX_STEP_BATLLE_STEP | duelModeBase.TRIGGER_WHEN_PRIVATE_KNOWLEDGE | duelModeBase.EQUIP_NOT_SENT_IF_MISSING_TARGET | duelModeBase.ZERO_ATK_DESTROYED | duelModeBase.STORE_ATTACK_REPLAYS | duelModeBase.SINGLE_CHAIN_IN_DAMAGE_SUBSTEP | duelModeBase.CAN_REPOS_IF_NON_SUMPLAYER | duelModeBase.TCG_SEGOC_NONPUBLIC | duelModeBase.TCG_SEGOC_FIRSTTRIGGER,
    /** Master Rule 2 ruleset */
    MODE_MR2: duelModeBase.FIRST_TURN_DRAW | duelModeBase.ONE_FACEUP_FIELD | duelModeBase.SPSUMMON_ONCE_OLD_NEGATE | duelModeBase.RETURN_TO_DECK_TRIGGERS | duelModeBase.CANNOT_SUMMON_OATH_OLD,
    /** Master Rule 3 ruleset */
    MODE_MR3: duelModeBase.PZONE | duelModeBase.SEPARATE_PZONE | duelModeBase.SPSUMMON_ONCE_OLD_NEGATE | duelModeBase.RETURN_TO_DECK_TRIGGERS | duelModeBase.CANNOT_SUMMON_OATH_OLD,
    /** New Master Rule ruleset */
    MODE_MR4: duelModeBase.PZONE | duelModeBase.EMZONE | duelModeBase.SPSUMMON_ONCE_OLD_NEGATE | duelModeBase.RETURN_TO_DECK_TRIGGERS | duelModeBase.CANNOT_SUMMON_OATH_OLD,
    /** New Master Rule (April 2020) ruleset */
    MODE_MR5: duelModeBase.PZONE | duelModeBase.EMZONE | duelModeBase.FSX_MMZONE | duelModeBase.TRAP_MONSTERS_NOT_USE_ZONE | duelModeBase.TRIGGER_ONLY_IN_LOCATION
  };
  var OcgDuelMode = duelModeBase2;
  var ocgDuelModeMapElements = Object.values(duelModeBase);
  function ocgDuelModeParse(mode) {
    return ocgDuelModeMapElements.filter((x) => mode & x);
  }
  var OcgLogType = {
    /** Error. */
    ERROR: 0,
    /** From script. */
    FROM_SCRIPT: 1,
    /** Debug. */
    FOR_DEBUG: 2,
    /** Undefined. */
    UNDEFINED: 3
  };
  var OcgQueryFlags = {
    /** Code. */
    CODE: 1,
    /** Position. */
    POSITION: 2,
    /** Aliases. */
    ALIAS: 4,
    /** Type. */
    TYPE: 8,
    /** Level. */
    LEVEL: 16,
    /** Rank. */
    RANK: 32,
    /** Attribute. */
    ATTRIBUTE: 64,
    /** Race. */
    RACE: 128,
    /** Attack. */
    ATTACK: 256,
    /** Defense. */
    DEFENSE: 512,
    /** Base attack. */
    BASE_ATTACK: 1024,
    /** Base defense. */
    BASE_DEFENSE: 2048,
    /** Reason. */
    REASON: 4096,
    /** Reason card. */
    REASON_CARD: 8192,
    /** Equipped to card. */
    EQUIP_CARD: 16384,
    /** Targeted card. */
    TARGET_CARD: 32768,
    /** Overlayed card. */
    OVERLAY_CARD: 65536,
    /** Counters. */
    COUNTERS: 131072,
    /** Owner. */
    OWNER: 262144,
    /** Status. */
    STATUS: 524288,
    /** Is public knowledge. */
    IS_PUBLIC: 1048576,
    /** Left pendulum scale. */
    LSCALE: 2097152,
    /** Right pendulum scale. */
    RSCALE: 4194304,
    /** Link arrows. */
    LINK: 8388608,
    /** Is hidden. */
    IS_HIDDEN: 16777216,
    /** Cover. */
    COVER: 33554432
  };
  var OcgScope = {
    /** OCG legal. */
    OCG: 1,
    /** TCG legal.*/
    TCG: 2,
    /** Anime card.*/
    ANIME: 4,
    /** Cannot be used in a duel.*/
    ILLEGAL: 8,
    /** Video game card.*/
    VIDEO_GAME: 16,
    /** Custom card.*/
    CUSTOM: 32,
    /** Speed duel card.*/
    SPEED: 64,
    /** Prerelease.*/
    PRERELEASE: 256,
    /** Rush duel card.*/
    RUSH: 512,
    /** Rush duel legend card.*/
    LEGEND: 1024,
    /** Hidden.*/
    HIDDEN: 4096
  };
  var OcgPhase = {
    /** Draw phase. */
    DRAW: 1,
    /** Stand-by phase. */
    STANDBY: 2,
    /** Main phase 1. */
    MAIN1: 4,
    /** Battle phase: start step */
    BATTLE_START: 8,
    /** Battle phase: battle step */
    BATTLE_STEP: 16,
    /** Battle phase: damage step */
    DAMAGE: 32,
    /** Battle phase: damage calculation */
    DAMAGE_CAL: 64,
    /** Battle phase: end step */
    BATTLE: 128,
    /** Main phase 2. */
    MAIN2: 256,
    /** End phase. */
    END: 512
  };
  var OcgHintType = {
    /** Event. */
    EVENT: 1,
    /** Message. */
    MESSAGE: 2,
    /** Select message. */
    SELECTMSG: 3,
    /** Operation selected. */
    OPSELECTED: 4,
    /** Effect. */
    EFFECT: 5,
    /** Race. */
    RACE: 6,
    /** Attribute. */
    ATTRIB: 7,
    /** Card code. */
    CODE: 8,
    /** Number. */
    NUMBER: 9,
    /** Card. */
    CARD: 10,
    /** Zone. */
    ZONE: 11
  };
  var OcgHintTiming = {
    /** In draw phase */
    DRAW_PHASE: 1,
    /** In standby phase */
    STANDBY_PHASE: 2,
    /** Before end of main */
    MAIN_END: 4,
    /** In battle phase */
    BATTLE_START: 8,
    /** After battle */
    BATTLE_END: 16,
    /** In end phase */
    END_PHASE: 32,
    /** After summon */
    SUMMON: 64,
    /** After special summon */
    SPSUMMON: 128,
    /** After flip summon */
    FLIPSUMMON: 256,
    /** After monster set */
    MSET: 512,
    /** After spell set */
    SSET: 1024,
    /** After pos change */
    POS_CHANGE: 2048,
    /** In attack declaration */
    ATTACK: 4096,
    /** In damage step */
    DAMAGE_STEP: 8192,
    /** In damage calculation */
    DAMAGE_CAL: 16384,
    /** After chain resolved */
    CHAIN_END: 32768,
    /** After card draw */
    DRAW: 65536,
    /** After damage */
    DAMAGE: 131072,
    /** After recover */
    RECOVER: 262144,
    /** After destroy */
    DESTROY: 524288,
    /** After banis */
    REMOVE: 1048576,
    /** After card added to the hand */
    TOHAND: 2097152,
    /** After card sent to the deck */
    TODECK: 4194304,
    /** After card sent to the graveyard */
    TOGRAVE: 8388608,
    /** Battle phase */
    BATTLE_PHASE: 16777216,
    /** After equip */
    EQUIP: 33554432,
    /** Battle step end */
    BATTLE_STEP_END: 67108864,
    /** Battled */
    BATTLED: 134217728
  };
  var ocgHintTimingMapElements = Object.values(OcgHintTiming);
  function ocgHintTimingParse(timing) {
    return ocgHintTimingMapElements.filter((x) => timing & x);
  }

  // src/vendor/ocgcore/sdk/src/queries.ts
  function readQuery(reader) {
    if (reader.avail === 0) return null;
    const result = {};
    const seen = /* @__PURE__ */ new Set();
    while (reader.avail > 0) {
      let exact = function(length) {
        if (record.avail !== length) throw new Error("OCG_QUERY_INVALID_PAYLOAD_SIZE");
      }, unsigned = function() {
        exact(4);
        return record.u32();
      }, signed = function() {
        exact(4);
        return record.i32();
      }, bit = function() {
        exact(1);
        const value = record.u8();
        if (value > 1) throw new Error("OCG_QUERY_INVALID_BOOLEAN");
        return value === 1;
      }, entries = function(width) {
        if (record.avail < 4) throw new Error("OCG_QUERY_MISSING_ARRAY_COUNT");
        const count = record.u32();
        if (record.avail !== count * width) throw new Error("OCG_QUERY_INVALID_ARRAY_SIZE");
        return count;
      };
      const size = reader.u16();
      if (size === 0) {
        if (seen.size) throw new Error("OCG_QUERY_EMPTY_AFTER_FIELDS");
        return null;
      }
      if (size < 4) throw new Error("OCG_QUERY_INVALID_RECORD_SIZE");
      const record = reader.sub(size);
      const flag = record.u32();
      if (seen.has(flag)) throw new Error("OCG_QUERY_DUPLICATE_FLAG");
      seen.add(flag);
      if (flag === 2147483648) {
        if (record.avail !== 0) throw new Error("OCG_QUERY_INVALID_END_SIZE");
        return result;
      }
      switch (flag) {
        case OcgQueryFlags.CODE:
          result.code = unsigned();
          break;
        case OcgQueryFlags.POSITION:
          result.position = unsigned();
          break;
        case OcgQueryFlags.ALIAS:
          result.alias = unsigned();
          break;
        case OcgQueryFlags.TYPE:
          result.type = unsigned();
          break;
        case OcgQueryFlags.LEVEL:
          result.level = unsigned();
          break;
        case OcgQueryFlags.RANK:
          result.rank = unsigned();
          break;
        case OcgQueryFlags.ATTRIBUTE:
          result.attribute = unsigned();
          break;
        case OcgQueryFlags.RACE:
          exact(8);
          result.race = record.u64();
          break;
        case OcgQueryFlags.ATTACK:
          result.attack = signed();
          break;
        case OcgQueryFlags.DEFENSE:
          result.defense = signed();
          break;
        case OcgQueryFlags.BASE_ATTACK:
          result.baseAttack = signed();
          break;
        case OcgQueryFlags.BASE_DEFENSE:
          result.baseDefense = signed();
          break;
        case OcgQueryFlags.REASON:
          result.reason = unsigned();
          break;
        case OcgQueryFlags.COVER:
          result.cover = unsigned();
          break;
        case OcgQueryFlags.REASON_CARD:
        case OcgQueryFlags.EQUIP_CARD: {
          exact(10);
          const card = parseInfoLocation(record);
          result[flag === OcgQueryFlags.REASON_CARD ? "reasonCard" : "equipCard"] = isInfoLocationEmpty(card) ? null : card;
          break;
        }
        case OcgQueryFlags.TARGET_CARD: {
          const count = entries(10);
          result.targetCards = [];
          for (let i = 0; i < count; i++) {
            const card = parseInfoLocation(record);
            if (isInfoLocationEmpty(card)) throw new Error("OCG_QUERY_EMPTY_TARGET");
            result.targetCards.push(card);
          }
          break;
        }
        case OcgQueryFlags.OVERLAY_CARD: {
          const count = entries(4);
          result.overlayCards = Array.from({ length: count }, () => record.u32());
          break;
        }
        case OcgQueryFlags.COUNTERS: {
          const count = entries(4);
          result.counters = {};
          for (let i = 0; i < count; i++) {
            const kind = record.u16();
            const amount = record.u16();
            if (Object.prototype.hasOwnProperty.call(result.counters, kind))
              throw new Error("OCG_QUERY_DUPLICATE_COUNTER");
            result.counters[kind] = amount;
          }
          break;
        }
        case OcgQueryFlags.OWNER: {
          exact(1);
          result.owner = record.u8();
          if (result.owner > 1) throw new Error("OCG_QUERY_INVALID_OWNER");
          break;
        }
        case OcgQueryFlags.STATUS:
          result.status = unsigned();
          break;
        case OcgQueryFlags.IS_PUBLIC:
          result.isPublic = bit();
          break;
        case OcgQueryFlags.LSCALE:
          result.leftScale = unsigned();
          break;
        case OcgQueryFlags.RSCALE:
          result.rightScale = unsigned();
          break;
        case OcgQueryFlags.IS_HIDDEN:
          result.isHidden = bit();
          break;
        case OcgQueryFlags.LINK:
          exact(8);
          result.link = { rating: record.u32(), marker: record.u32() };
          break;
        default:
          throw new Error("OCG_QUERY_UNKNOWN_FLAG_" + flag.toString(16));
      }
      if (record.avail !== 0) throw new Error("OCG_QUERY_UNCONSUMED_PAYLOAD");
    }
    throw new Error("OCG_QUERY_MISSING_END");
  }
  function readQueryLocation(reader) {
    const size = reader.u32();
    if (size !== reader.avail) throw new Error("OCG_QUERY_LOCATION_SIZE_MISMATCH");
    const payload = reader.sub(size);
    const cards = [];
    while (payload.avail > 0) cards.push(readQuery(payload));
    return cards;
  }
  function readField(reader) {
    return {
      flags: BigInt(reader.u32()),
      players: Array.from(
        { length: 2 },
        () => ({
          lp: reader.u32(),
          monsters: Array.from(
            { length: 7 },
            () => reader.u8() != 0 ? {
              position: reader.u8(),
              materials: reader.u32()
            } : null
          ),
          spells: Array.from(
            { length: 8 },
            () => reader.u8() != 0 ? {
              position: reader.u8(),
              materials: reader.u32()
            } : null
          ),
          deck_size: reader.u32(),
          hand_size: reader.u32(),
          grave_size: reader.u32(),
          banish_size: reader.u32(),
          extra_size: reader.u32(),
          extra_faceup_count: reader.u32()
        })
      ),
      chain: Array.from({ length: reader.u32() }, () => ({
        code: reader.u32(),
        ...parseInfoLocation(reader),
        triggering_controller: reader.u8(),
        triggering_location: reader.u8(),
        triggering_sequence: reader.u32(),
        description: reader.u64()
      }))
    };
  }

  // src/vendor/ocgcore/sdk/src/type_message.ts
  var OcgEffectClientMode = /* @__PURE__ */ ((OcgEffectClientMode2) => {
    OcgEffectClientMode2[OcgEffectClientMode2["NORMAL"] = 0] = "NORMAL";
    OcgEffectClientMode2[OcgEffectClientMode2["RESOLVE"] = 1] = "RESOLVE";
    OcgEffectClientMode2[OcgEffectClientMode2["RESET"] = 2] = "RESET";
    return OcgEffectClientMode2;
  })(OcgEffectClientMode || {});
  var OcgCardHintType = /* @__PURE__ */ ((OcgCardHintType2) => {
    OcgCardHintType2[OcgCardHintType2["TURN"] = 1] = "TURN";
    OcgCardHintType2[OcgCardHintType2["CARD"] = 2] = "CARD";
    OcgCardHintType2[OcgCardHintType2["RACE"] = 3] = "RACE";
    OcgCardHintType2[OcgCardHintType2["ATTRIBUTE"] = 4] = "ATTRIBUTE";
    OcgCardHintType2[OcgCardHintType2["NUMBER"] = 5] = "NUMBER";
    OcgCardHintType2[OcgCardHintType2["DESC_ADD"] = 6] = "DESC_ADD";
    OcgCardHintType2[OcgCardHintType2["DESC_REMOVE"] = 7] = "DESC_REMOVE";
    return OcgCardHintType2;
  })(OcgCardHintType || {});
  var OcgPlayerHintType = /* @__PURE__ */ ((OcgPlayerHintType2) => {
    OcgPlayerHintType2[OcgPlayerHintType2["DESC_ADD"] = 6] = "DESC_ADD";
    OcgPlayerHintType2[OcgPlayerHintType2["DESC_REMOVE"] = 7] = "DESC_REMOVE";
    return OcgPlayerHintType2;
  })(OcgPlayerHintType || {});
  var OcgMessageType = /* @__PURE__ */ ((OcgMessageType2) => {
    OcgMessageType2[OcgMessageType2["RETRY"] = 1] = "RETRY";
    OcgMessageType2[OcgMessageType2["HINT"] = 2] = "HINT";
    OcgMessageType2[OcgMessageType2["WAITING"] = 3] = "WAITING";
    OcgMessageType2[OcgMessageType2["START"] = 4] = "START";
    OcgMessageType2[OcgMessageType2["WIN"] = 5] = "WIN";
    OcgMessageType2[OcgMessageType2["UPDATE_DATA"] = 6] = "UPDATE_DATA";
    OcgMessageType2[OcgMessageType2["UPDATE_CARD"] = 7] = "UPDATE_CARD";
    OcgMessageType2[OcgMessageType2["REQUEST_DECK"] = 8] = "REQUEST_DECK";
    OcgMessageType2[OcgMessageType2["SELECT_BATTLECMD"] = 10] = "SELECT_BATTLECMD";
    OcgMessageType2[OcgMessageType2["SELECT_IDLECMD"] = 11] = "SELECT_IDLECMD";
    OcgMessageType2[OcgMessageType2["SELECT_EFFECTYN"] = 12] = "SELECT_EFFECTYN";
    OcgMessageType2[OcgMessageType2["SELECT_YESNO"] = 13] = "SELECT_YESNO";
    OcgMessageType2[OcgMessageType2["SELECT_OPTION"] = 14] = "SELECT_OPTION";
    OcgMessageType2[OcgMessageType2["SELECT_CARD"] = 15] = "SELECT_CARD";
    OcgMessageType2[OcgMessageType2["SELECT_CHAIN"] = 16] = "SELECT_CHAIN";
    OcgMessageType2[OcgMessageType2["SELECT_PLACE"] = 18] = "SELECT_PLACE";
    OcgMessageType2[OcgMessageType2["SELECT_POSITION"] = 19] = "SELECT_POSITION";
    OcgMessageType2[OcgMessageType2["SELECT_TRIBUTE"] = 20] = "SELECT_TRIBUTE";
    OcgMessageType2[OcgMessageType2["SORT_CHAIN"] = 21] = "SORT_CHAIN";
    OcgMessageType2[OcgMessageType2["SELECT_COUNTER"] = 22] = "SELECT_COUNTER";
    OcgMessageType2[OcgMessageType2["SELECT_SUM"] = 23] = "SELECT_SUM";
    OcgMessageType2[OcgMessageType2["SELECT_DISFIELD"] = 24] = "SELECT_DISFIELD";
    OcgMessageType2[OcgMessageType2["SORT_CARD"] = 25] = "SORT_CARD";
    OcgMessageType2[OcgMessageType2["SELECT_UNSELECT_CARD"] = 26] = "SELECT_UNSELECT_CARD";
    OcgMessageType2[OcgMessageType2["CONFIRM_DECKTOP"] = 30] = "CONFIRM_DECKTOP";
    OcgMessageType2[OcgMessageType2["CONFIRM_CARDS"] = 31] = "CONFIRM_CARDS";
    OcgMessageType2[OcgMessageType2["SHUFFLE_DECK"] = 32] = "SHUFFLE_DECK";
    OcgMessageType2[OcgMessageType2["SHUFFLE_HAND"] = 33] = "SHUFFLE_HAND";
    OcgMessageType2[OcgMessageType2["REFRESH_DECK"] = 34] = "REFRESH_DECK";
    OcgMessageType2[OcgMessageType2["SWAP_GRAVE_DECK"] = 35] = "SWAP_GRAVE_DECK";
    OcgMessageType2[OcgMessageType2["SHUFFLE_SET_CARD"] = 36] = "SHUFFLE_SET_CARD";
    OcgMessageType2[OcgMessageType2["REVERSE_DECK"] = 37] = "REVERSE_DECK";
    OcgMessageType2[OcgMessageType2["DECK_TOP"] = 38] = "DECK_TOP";
    OcgMessageType2[OcgMessageType2["SHUFFLE_EXTRA"] = 39] = "SHUFFLE_EXTRA";
    OcgMessageType2[OcgMessageType2["NEW_TURN"] = 40] = "NEW_TURN";
    OcgMessageType2[OcgMessageType2["NEW_PHASE"] = 41] = "NEW_PHASE";
    OcgMessageType2[OcgMessageType2["CONFIRM_EXTRATOP"] = 42] = "CONFIRM_EXTRATOP";
    OcgMessageType2[OcgMessageType2["MOVE"] = 50] = "MOVE";
    OcgMessageType2[OcgMessageType2["POS_CHANGE"] = 53] = "POS_CHANGE";
    OcgMessageType2[OcgMessageType2["SET"] = 54] = "SET";
    OcgMessageType2[OcgMessageType2["SWAP"] = 55] = "SWAP";
    OcgMessageType2[OcgMessageType2["FIELD_DISABLED"] = 56] = "FIELD_DISABLED";
    OcgMessageType2[OcgMessageType2["SUMMONING"] = 60] = "SUMMONING";
    OcgMessageType2[OcgMessageType2["SUMMONED"] = 61] = "SUMMONED";
    OcgMessageType2[OcgMessageType2["SPSUMMONING"] = 62] = "SPSUMMONING";
    OcgMessageType2[OcgMessageType2["SPSUMMONED"] = 63] = "SPSUMMONED";
    OcgMessageType2[OcgMessageType2["FLIPSUMMONING"] = 64] = "FLIPSUMMONING";
    OcgMessageType2[OcgMessageType2["FLIPSUMMONED"] = 65] = "FLIPSUMMONED";
    OcgMessageType2[OcgMessageType2["CHAINING"] = 70] = "CHAINING";
    OcgMessageType2[OcgMessageType2["CHAINED"] = 71] = "CHAINED";
    OcgMessageType2[OcgMessageType2["CHAIN_SOLVING"] = 72] = "CHAIN_SOLVING";
    OcgMessageType2[OcgMessageType2["CHAIN_SOLVED"] = 73] = "CHAIN_SOLVED";
    OcgMessageType2[OcgMessageType2["CHAIN_END"] = 74] = "CHAIN_END";
    OcgMessageType2[OcgMessageType2["CHAIN_NEGATED"] = 75] = "CHAIN_NEGATED";
    OcgMessageType2[OcgMessageType2["CHAIN_DISABLED"] = 76] = "CHAIN_DISABLED";
    OcgMessageType2[OcgMessageType2["CARD_SELECTED"] = 80] = "CARD_SELECTED";
    OcgMessageType2[OcgMessageType2["RANDOM_SELECTED"] = 81] = "RANDOM_SELECTED";
    OcgMessageType2[OcgMessageType2["BECOME_TARGET"] = 83] = "BECOME_TARGET";
    OcgMessageType2[OcgMessageType2["DRAW"] = 90] = "DRAW";
    OcgMessageType2[OcgMessageType2["DAMAGE"] = 91] = "DAMAGE";
    OcgMessageType2[OcgMessageType2["RECOVER"] = 92] = "RECOVER";
    OcgMessageType2[OcgMessageType2["EQUIP"] = 93] = "EQUIP";
    OcgMessageType2[OcgMessageType2["LPUPDATE"] = 94] = "LPUPDATE";
    OcgMessageType2[OcgMessageType2["CARD_TARGET"] = 96] = "CARD_TARGET";
    OcgMessageType2[OcgMessageType2["CANCEL_TARGET"] = 97] = "CANCEL_TARGET";
    OcgMessageType2[OcgMessageType2["PAY_LPCOST"] = 100] = "PAY_LPCOST";
    OcgMessageType2[OcgMessageType2["ADD_COUNTER"] = 101] = "ADD_COUNTER";
    OcgMessageType2[OcgMessageType2["REMOVE_COUNTER"] = 102] = "REMOVE_COUNTER";
    OcgMessageType2[OcgMessageType2["ATTACK"] = 110] = "ATTACK";
    OcgMessageType2[OcgMessageType2["BATTLE"] = 111] = "BATTLE";
    OcgMessageType2[OcgMessageType2["ATTACK_DISABLED"] = 112] = "ATTACK_DISABLED";
    OcgMessageType2[OcgMessageType2["DAMAGE_STEP_START"] = 113] = "DAMAGE_STEP_START";
    OcgMessageType2[OcgMessageType2["DAMAGE_STEP_END"] = 114] = "DAMAGE_STEP_END";
    OcgMessageType2[OcgMessageType2["MISSED_EFFECT"] = 120] = "MISSED_EFFECT";
    OcgMessageType2[OcgMessageType2["BE_CHAIN_TARGET"] = 121] = "BE_CHAIN_TARGET";
    OcgMessageType2[OcgMessageType2["CREATE_RELATION"] = 122] = "CREATE_RELATION";
    OcgMessageType2[OcgMessageType2["RELEASE_RELATION"] = 123] = "RELEASE_RELATION";
    OcgMessageType2[OcgMessageType2["TOSS_COIN"] = 130] = "TOSS_COIN";
    OcgMessageType2[OcgMessageType2["TOSS_DICE"] = 131] = "TOSS_DICE";
    OcgMessageType2[OcgMessageType2["ROCK_PAPER_SCISSORS"] = 132] = "ROCK_PAPER_SCISSORS";
    OcgMessageType2[OcgMessageType2["HAND_RES"] = 133] = "HAND_RES";
    OcgMessageType2[OcgMessageType2["ANNOUNCE_RACE"] = 140] = "ANNOUNCE_RACE";
    OcgMessageType2[OcgMessageType2["ANNOUNCE_ATTRIB"] = 141] = "ANNOUNCE_ATTRIB";
    OcgMessageType2[OcgMessageType2["ANNOUNCE_CARD"] = 142] = "ANNOUNCE_CARD";
    OcgMessageType2[OcgMessageType2["ANNOUNCE_NUMBER"] = 143] = "ANNOUNCE_NUMBER";
    OcgMessageType2[OcgMessageType2["CARD_HINT"] = 160] = "CARD_HINT";
    OcgMessageType2[OcgMessageType2["TAG_SWAP"] = 161] = "TAG_SWAP";
    OcgMessageType2[OcgMessageType2["RELOAD_FIELD"] = 162] = "RELOAD_FIELD";
    OcgMessageType2[OcgMessageType2["AI_NAME"] = 163] = "AI_NAME";
    OcgMessageType2[OcgMessageType2["SHOW_HINT"] = 164] = "SHOW_HINT";
    OcgMessageType2[OcgMessageType2["PLAYER_HINT"] = 165] = "PLAYER_HINT";
    OcgMessageType2[OcgMessageType2["MATCH_KILL"] = 170] = "MATCH_KILL";
    OcgMessageType2[OcgMessageType2["CUSTOM_MSG"] = 180] = "CUSTOM_MSG";
    OcgMessageType2[OcgMessageType2["REMOVE_CARDS"] = 190] = "REMOVE_CARDS";
    return OcgMessageType2;
  })(OcgMessageType || {});

  // src/vendor/ocgcore/sdk/src/messages.ts
  function parseInfoLocation(reader) {
    const controller = reader.u8();
    const location = reader.u8();
    const sequence = reader.u32();
    const position = reader.u32();
    if (location & OcgLocation.OVERLAY) {
      return {
        controller,
        location: location & ~OcgLocation.OVERLAY,
        sequence,
        position: OcgPosition.FACEUP_ATTACK,
        overlay_sequence: position
      };
    } else {
      return {
        controller,
        location,
        sequence,
        position
      };
    }
  }
  function isInfoLocationEmpty(loc) {
    return !loc.controller && !loc.location && !loc.sequence && !loc.position && !loc.overlay_sequence;
  }
  function readMessage(reader) {
    const type = reader.u8();
    switch (type) {
      case 1 /* RETRY */:
        return {
          type
        };
      case 2 /* HINT */:
        return {
          type,
          hint_type: reader.u8(),
          player: reader.u8(),
          hint: reader.avail > 4 ? reader.u64() : BigInt(reader.u32())
        };
      case 5 /* WIN */:
        return {
          type,
          player: reader.u8(),
          reason: reader.u8()
        };
      case 10 /* SELECT_BATTLECMD */:
        return {
          type,
          player: reader.u8(),
          chains: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32(),
            description: reader.u64(),
            client_mode: reader.u8()
          })),
          attacks: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u8(),
            can_direct: reader.u8() != 0
          })),
          to_m2: reader.u8() != 0,
          to_ep: reader.u8() != 0
        };
      case 11 /* SELECT_IDLECMD */:
        return {
          type,
          player: reader.u8(),
          summons: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32()
          })),
          special_summons: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32()
          })),
          pos_changes: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u8()
          })),
          monster_sets: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32()
          })),
          spell_sets: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32()
          })),
          activates: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32(),
            description: reader.u64(),
            client_mode: reader.u8()
          })),
          to_bp: reader.u8() != 0,
          to_ep: reader.u8() != 0,
          shuffle: reader.u8() != 0
        };
      case 12 /* SELECT_EFFECTYN */:
        return {
          type,
          player: reader.u8(),
          code: reader.u32(),
          ...parseInfoLocation(reader),
          description: reader.u64()
        };
      case 13 /* SELECT_YESNO */:
        return {
          type,
          player: reader.u8(),
          description: reader.u64()
        };
      case 14 /* SELECT_OPTION */:
        return {
          type,
          player: reader.u8(),
          options: Array.from({ length: reader.u8() }, () => reader.u64())
        };
      case 15 /* SELECT_CARD */:
        return {
          type,
          player: reader.u8(),
          can_cancel: reader.u8() != 0,
          min: reader.u32(),
          max: reader.u32(),
          selects: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            ...parseInfoLocation(reader)
          }))
        };
      case 16 /* SELECT_CHAIN */:
        return {
          type,
          player: reader.u8(),
          spe_count: reader.u8(),
          forced: reader.u8() != 0,
          hint_timing: reader.u32(),
          hint_timing_other: reader.u32(),
          selects: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            ...parseInfoLocation(reader),
            description: reader.u64(),
            client_mode: reader.u8()
          }))
        };
      case 18 /* SELECT_PLACE */:
        return {
          type,
          player: reader.u8(),
          count: reader.u8(),
          field_mask: reader.u32()
        };
      case 19 /* SELECT_POSITION */:
        return {
          type,
          player: reader.u8(),
          code: reader.u32(),
          positions: reader.u8()
        };
      case 20 /* SELECT_TRIBUTE */:
        return {
          type,
          player: reader.u8(),
          can_cancel: reader.u8() != 0,
          min: reader.u32(),
          max: reader.u32(),
          selects: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32(),
            release_param: reader.u8()
          }))
        };
      case 21 /* SORT_CHAIN */:
        return {
          type,
          player: reader.u8(),
          cards: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u32(),
            sequence: reader.u32()
          }))
        };
      case 22 /* SELECT_COUNTER */:
        return {
          type,
          player: reader.u8(),
          counter_type: reader.u16(),
          count: reader.u16(),
          cards: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u8(),
            count: reader.u16()
          }))
        };
      case 23 /* SELECT_SUM */:
        return {
          type,
          player: reader.u8(),
          select_max: reader.u8(),
          amount: reader.u32(),
          min: reader.u32(),
          max: reader.u32(),
          selects_must: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            ...parseInfoLocation(reader),
            amount: reader.u32()
          })),
          selects: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            ...parseInfoLocation(reader),
            amount: reader.u32()
          }))
        };
      case 24 /* SELECT_DISFIELD */:
        return {
          type,
          player: reader.u8(),
          count: reader.u8(),
          field_mask: reader.u32()
        };
      case 25 /* SORT_CARD */:
        return {
          type,
          player: reader.u8(),
          cards: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u32(),
            sequence: reader.u32()
          }))
        };
      case 26 /* SELECT_UNSELECT_CARD */:
        return {
          type,
          player: reader.u8(),
          can_finish: reader.u8() != 0,
          can_cancel: reader.u8() != 0,
          min: reader.u32(),
          max: reader.u32(),
          select_cards: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            ...parseInfoLocation(reader)
          })),
          unselect_cards: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            ...parseInfoLocation(reader)
          }))
        };
      case 30 /* CONFIRM_DECKTOP */:
        return {
          type,
          player: reader.u8(),
          cards: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32()
          }))
        };
      case 31 /* CONFIRM_CARDS */:
        return {
          type,
          player: reader.u8(),
          cards: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32()
          }))
        };
      case 32 /* SHUFFLE_DECK */:
        return {
          type,
          player: reader.u8()
        };
      case 33 /* SHUFFLE_HAND */:
        return {
          type,
          player: reader.u8(),
          cards: Array.from({ length: reader.u32() }, () => reader.u32())
        };
      case 34 /* REFRESH_DECK */:
        return {
          type
        };
      case 35 /* SWAP_GRAVE_DECK */:
        return {
          type,
          player: reader.u8(),
          prev_extra_size: reader.u32(),
          returned_to_extra: (() => {
            const ret = [];
            const bytes = reader.bytes(reader.u32());
            for (let i = 0; i < bytes.length * 8; i++) {
              const value = bytes[Math.floor(i / 8)] & 1 << i % 8;
              if (value) {
                ret.push(i);
              }
            }
            return ret;
          })()
        };
      case 36 /* SHUFFLE_SET_CARD */: {
        return {
          type,
          location: reader.u8(),
          cards: (() => {
            const length = reader.u8();
            const from = Array.from({ length }, (_) => parseInfoLocation(reader));
            const to = Array.from({ length }, (_) => parseInfoLocation(reader));
            return Array.from({ length }, (_, i) => ({
              from: from[i],
              to: to[i]
            }));
          })()
        };
      }
      case 37 /* REVERSE_DECK */:
        return {
          type
        };
      case 38 /* DECK_TOP */:
        return {
          type,
          player: reader.u8(),
          count: reader.u32(),
          code: reader.u32(),
          position: reader.u32()
        };
      case 39 /* SHUFFLE_EXTRA */:
        return {
          type,
          player: reader.u8(),
          cards: Array.from({ length: reader.u32() }, () => reader.u32())
        };
      case 40 /* NEW_TURN */:
        return {
          type,
          player: reader.u8()
        };
      case 41 /* NEW_PHASE */:
        return {
          type,
          phase: reader.u16()
        };
      case 42 /* CONFIRM_EXTRATOP */:
        return {
          type,
          player: reader.u8(),
          cards: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            controller: reader.u8(),
            location: reader.u8(),
            sequence: reader.u32()
          }))
        };
      case 50 /* MOVE */:
        return {
          type,
          card: reader.u32(),
          from: parseInfoLocation(reader),
          to: parseInfoLocation(reader),
          reason: reader.u32()
        };
      case 53 /* POS_CHANGE */:
        return {
          type,
          code: reader.u32(),
          controller: reader.u8(),
          location: reader.u8(),
          sequence: reader.u8(),
          prev_position: reader.u8(),
          position: reader.u8()
        };
      case 54 /* SET */:
        return {
          type,
          code: reader.u32(),
          ...parseInfoLocation(reader)
        };
      case 55 /* SWAP */:
        return {
          type,
          card1: {
            code: reader.u32(),
            ...parseInfoLocation(reader)
          },
          card2: {
            code: reader.u32(),
            ...parseInfoLocation(reader)
          }
        };
      case 56 /* FIELD_DISABLED */:
        return {
          type,
          field_mask: reader.u32()
        };
      case 60 /* SUMMONING */:
        return {
          type,
          code: reader.u32(),
          ...parseInfoLocation(reader)
        };
      case 61 /* SUMMONED */:
        return {
          type
        };
      case 62 /* SPSUMMONING */:
        return {
          type,
          code: reader.u32(),
          ...parseInfoLocation(reader)
        };
      case 63 /* SPSUMMONED */:
        return {
          type
        };
      case 64 /* FLIPSUMMONING */:
        return {
          type,
          code: reader.u32(),
          ...parseInfoLocation(reader)
        };
      case 65 /* FLIPSUMMONED */:
        return {
          type
        };
      case 70 /* CHAINING */:
        return {
          type,
          code: reader.u32(),
          ...parseInfoLocation(reader),
          triggering_controller: reader.u8(),
          triggering_location: reader.u8(),
          triggering_sequence: reader.u32(),
          description: reader.u64(),
          chain_size: reader.u32()
        };
      case 71 /* CHAINED */:
        return {
          type,
          chain_size: reader.u8()
        };
      case 72 /* CHAIN_SOLVING */:
        return {
          type,
          chain_size: reader.u8()
        };
      case 73 /* CHAIN_SOLVED */:
        return {
          type,
          chain_size: reader.u8()
        };
      case 74 /* CHAIN_END */:
        return {
          type
        };
      case 75 /* CHAIN_NEGATED */:
        return {
          type,
          chain_size: reader.u8()
        };
      case 76 /* CHAIN_DISABLED */:
        return {
          type,
          chain_size: reader.u8()
        };
      case 80 /* CARD_SELECTED */:
        return {
          type,
          cards: Array.from(
            { length: reader.u32() },
            () => parseInfoLocation(reader)
          )
        };
      case 81 /* RANDOM_SELECTED */:
        return {
          type,
          player: reader.u8(),
          cards: Array.from(
            { length: reader.u32() },
            () => parseInfoLocation(reader)
          )
        };
      case 83 /* BECOME_TARGET */:
        return {
          type,
          cards: Array.from(
            { length: reader.u32() },
            () => parseInfoLocation(reader)
          )
        };
      case 90 /* DRAW */:
        return {
          type,
          player: reader.u8(),
          drawn: Array.from({ length: reader.u32() }, () => ({
            code: reader.u32(),
            position: reader.u32()
          }))
        };
      case 91 /* DAMAGE */:
        return {
          type,
          player: reader.u8(),
          amount: reader.u32()
        };
      case 92 /* RECOVER */:
        return {
          type,
          player: reader.u8(),
          amount: reader.u32()
        };
      case 93 /* EQUIP */:
        return {
          type,
          card: parseInfoLocation(reader),
          target: parseInfoLocation(reader)
        };
      case 94 /* LPUPDATE */:
        return {
          type,
          player: reader.u8(),
          lp: reader.u32()
        };
      case 96 /* CARD_TARGET */:
        return {
          type,
          card: parseInfoLocation(reader),
          target: parseInfoLocation(reader)
        };
      case 97 /* CANCEL_TARGET */:
        return {
          type,
          card: parseInfoLocation(reader),
          target: parseInfoLocation(reader)
        };
      case 100 /* PAY_LPCOST */:
        return {
          type,
          player: reader.u8(),
          amount: reader.u32()
        };
      case 101 /* ADD_COUNTER */:
        return {
          type,
          counter_type: reader.u16(),
          controller: reader.u8(),
          location: reader.u8(),
          sequence: reader.u8(),
          count: reader.u16()
        };
      case 102 /* REMOVE_COUNTER */:
        return {
          type,
          counter_type: reader.u16(),
          controller: reader.u8(),
          location: reader.u8(),
          sequence: reader.u8(),
          count: reader.u16()
        };
      case 110 /* ATTACK */:
        return {
          type,
          card: parseInfoLocation(reader),
          target: (() => {
            const loc = parseInfoLocation(reader);
            if (isInfoLocationEmpty(loc)) {
              return null;
            }
            return loc;
          })()
        };
      case 111 /* BATTLE */:
        return {
          type,
          card: {
            ...parseInfoLocation(reader),
            attack: reader.u32(),
            defense: reader.u32(),
            destroyed: reader.u8() != 0
          },
          target: {
            ...parseInfoLocation(reader),
            attack: reader.u32(),
            defense: reader.u32(),
            destroyed: reader.u8() != 0
          }
        };
      case 112 /* ATTACK_DISABLED */:
        return {
          type
        };
      case 113 /* DAMAGE_STEP_START */:
        return {
          type
        };
      case 114 /* DAMAGE_STEP_END */:
        return {
          type
        };
      case 120 /* MISSED_EFFECT */:
        return {
          type,
          ...parseInfoLocation(reader),
          code: reader.u32()
        };
      case 121 /* BE_CHAIN_TARGET */:
        return {
          type
        };
      case 122 /* CREATE_RELATION */:
        return {
          type
        };
      case 123 /* RELEASE_RELATION */:
        return {
          type
        };
      case 130 /* TOSS_COIN */:
        return {
          type,
          player: reader.u8(),
          results: Array.from({ length: reader.u8() }, () => reader.u8() != 0)
        };
      case 131 /* TOSS_DICE */:
        return {
          type,
          player: reader.u8(),
          results: Array.from({ length: reader.u8() }, () => reader.u8())
        };
      case 132 /* ROCK_PAPER_SCISSORS */:
        return {
          type,
          player: reader.u8()
        };
      case 133 /* HAND_RES */:
        return {
          type,
          results: (() => {
            const result = reader.u8();
            return [result & 3, result >> 2 & 3];
          })()
        };
      case 140 /* ANNOUNCE_RACE */:
        return {
          type,
          player: reader.u8(),
          count: reader.u8(),
          available: reader.u64()
        };
      case 141 /* ANNOUNCE_ATTRIB */:
        return {
          type,
          player: reader.u8(),
          count: reader.u8(),
          available: reader.u32()
        };
      case 142 /* ANNOUNCE_CARD */:
        return {
          type,
          player: reader.u8(),
          opcodes: Array.from({ length: reader.u8() }, () => reader.u64())
        };
      case 143 /* ANNOUNCE_NUMBER */:
        return {
          type,
          player: reader.u8(),
          options: Array.from({ length: reader.u8() }, () => reader.u64())
        };
      case 160 /* CARD_HINT */:
        return {
          type,
          ...parseInfoLocation(reader),
          card_hint: reader.u8(),
          description: reader.u64()
        };
      case 161 /* TAG_SWAP */: {
        const player = reader.u8();
        const deck_size = reader.u32();
        const extra_size = reader.u32();
        const extra_faceup_count = reader.u32();
        const hand_length = reader.u32();
        const deck_top_card = reader.u32();
        return {
          type,
          player,
          deck_size,
          extra_faceup_count,
          deck_top_card: deck_top_card == 0 ? null : deck_top_card,
          hand: Array.from({ length: hand_length }, () => ({
            code: reader.u32(),
            position: reader.u32()
          })),
          extra: Array.from({ length: extra_size }, () => ({
            code: reader.u32(),
            position: reader.u32()
          }))
        };
      }
      case 162 /* RELOAD_FIELD */:
        return {
          type,
          ...readField(reader)
        };
      case 163 /* AI_NAME */:
        return {
          type,
          name: (() => {
            const name = reader.bytes(reader.u16());
            reader.u8();
            return new TextDecoder().decode(name);
          })()
        };
      case 164 /* SHOW_HINT */:
        return {
          type,
          hint: (() => {
            const hint = reader.bytes(reader.u16());
            reader.u8();
            return new TextDecoder().decode(hint);
          })()
        };
      case 165 /* PLAYER_HINT */:
        return {
          type,
          player: reader.u8(),
          player_hint: reader.u8(),
          description: reader.u64()
        };
      case 170 /* MATCH_KILL */:
        return {
          type,
          card: reader.u32()
        };
      case 180 /* CUSTOM_MSG */:
        return {
          type
        };
      case 190 /* REMOVE_CARDS */:
        return {
          type,
          cards: Array.from(
            { length: reader.u32() },
            () => parseInfoLocation(reader)
          )
        };
      default:
        return null;
    }
  }

  // src/vendor/ocgcore/sdk/src/type_response.ts
  var OcgResponseType = /* @__PURE__ */ ((OcgResponseType2) => {
    OcgResponseType2[OcgResponseType2["SELECT_BATTLECMD"] = 0] = "SELECT_BATTLECMD";
    OcgResponseType2[OcgResponseType2["SELECT_IDLECMD"] = 1] = "SELECT_IDLECMD";
    OcgResponseType2[OcgResponseType2["SELECT_EFFECTYN"] = 2] = "SELECT_EFFECTYN";
    OcgResponseType2[OcgResponseType2["SELECT_YESNO"] = 3] = "SELECT_YESNO";
    OcgResponseType2[OcgResponseType2["SELECT_OPTION"] = 4] = "SELECT_OPTION";
    OcgResponseType2[OcgResponseType2["SELECT_CARD"] = 5] = "SELECT_CARD";
    OcgResponseType2[OcgResponseType2["SELECT_CARD_CODES"] = 6] = "SELECT_CARD_CODES";
    OcgResponseType2[OcgResponseType2["SELECT_UNSELECT_CARD"] = 7] = "SELECT_UNSELECT_CARD";
    OcgResponseType2[OcgResponseType2["SELECT_CHAIN"] = 8] = "SELECT_CHAIN";
    OcgResponseType2[OcgResponseType2["SELECT_DISFIELD"] = 9] = "SELECT_DISFIELD";
    OcgResponseType2[OcgResponseType2["SELECT_PLACE"] = 10] = "SELECT_PLACE";
    OcgResponseType2[OcgResponseType2["SELECT_POSITION"] = 11] = "SELECT_POSITION";
    OcgResponseType2[OcgResponseType2["SELECT_TRIBUTE"] = 12] = "SELECT_TRIBUTE";
    OcgResponseType2[OcgResponseType2["SELECT_COUNTER"] = 13] = "SELECT_COUNTER";
    OcgResponseType2[OcgResponseType2["SELECT_SUM"] = 14] = "SELECT_SUM";
    OcgResponseType2[OcgResponseType2["SORT_CARD"] = 15] = "SORT_CARD";
    OcgResponseType2[OcgResponseType2["ANNOUNCE_RACE"] = 16] = "ANNOUNCE_RACE";
    OcgResponseType2[OcgResponseType2["ANNOUNCE_ATTRIB"] = 17] = "ANNOUNCE_ATTRIB";
    OcgResponseType2[OcgResponseType2["ANNOUNCE_CARD"] = 18] = "ANNOUNCE_CARD";
    OcgResponseType2[OcgResponseType2["ANNOUNCE_NUMBER"] = 19] = "ANNOUNCE_NUMBER";
    OcgResponseType2[OcgResponseType2["ROCK_PAPER_SCISSORS"] = 20] = "ROCK_PAPER_SCISSORS";
    return OcgResponseType2;
  })(OcgResponseType || {});
  var SelectBattleCMDAction = /* @__PURE__ */ ((SelectBattleCMDAction2) => {
    SelectBattleCMDAction2[SelectBattleCMDAction2["SELECT_CHAIN"] = 0] = "SELECT_CHAIN";
    SelectBattleCMDAction2[SelectBattleCMDAction2["SELECT_BATTLE"] = 1] = "SELECT_BATTLE";
    SelectBattleCMDAction2[SelectBattleCMDAction2["TO_M2"] = 2] = "TO_M2";
    SelectBattleCMDAction2[SelectBattleCMDAction2["TO_EP"] = 3] = "TO_EP";
    return SelectBattleCMDAction2;
  })(SelectBattleCMDAction || {});
  var SelectIdleCMDAction = /* @__PURE__ */ ((SelectIdleCMDAction2) => {
    SelectIdleCMDAction2[SelectIdleCMDAction2["SELECT_SUMMON"] = 0] = "SELECT_SUMMON";
    SelectIdleCMDAction2[SelectIdleCMDAction2["SELECT_SPECIAL_SUMMON"] = 1] = "SELECT_SPECIAL_SUMMON";
    SelectIdleCMDAction2[SelectIdleCMDAction2["SELECT_POS_CHANGE"] = 2] = "SELECT_POS_CHANGE";
    SelectIdleCMDAction2[SelectIdleCMDAction2["SELECT_MONSTER_SET"] = 3] = "SELECT_MONSTER_SET";
    SelectIdleCMDAction2[SelectIdleCMDAction2["SELECT_SPELL_SET"] = 4] = "SELECT_SPELL_SET";
    SelectIdleCMDAction2[SelectIdleCMDAction2["SELECT_ACTIVATE"] = 5] = "SELECT_ACTIVATE";
    SelectIdleCMDAction2[SelectIdleCMDAction2["TO_BP"] = 6] = "TO_BP";
    SelectIdleCMDAction2[SelectIdleCMDAction2["TO_EP"] = 7] = "TO_EP";
    SelectIdleCMDAction2[SelectIdleCMDAction2["SHUFFLE"] = 8] = "SHUFFLE";
    return SelectIdleCMDAction2;
  })(SelectIdleCMDAction || {});

  // src/vendor/ocgcore/sdk/src/responses.ts
  function createResponse(response) {
    const writer = new BufferWriter();
    switch (response.type) {
      case 0 /* SELECT_BATTLECMD */:
        writer.i32(response.action | (response.index ?? 0) << 16);
        break;
      case 1 /* SELECT_IDLECMD */:
        writer.i32(response.action | (response.index ?? 0) << 16);
        break;
      case 2 /* SELECT_EFFECTYN */:
        writer.i32(response.yes ? 1 : 0);
        break;
      case 3 /* SELECT_YESNO */:
        writer.i32(response.yes ? 1 : 0);
        break;
      case 4 /* SELECT_OPTION */:
        writer.i32(response.index);
        break;
      case 5 /* SELECT_CARD */:
      case 12 /* SELECT_TRIBUTE */:
      case 14 /* SELECT_SUM */:
        if (response.indicies) {
          writer.i32(0);
          writer.i32(response.indicies.length);
          for (const i of response.indicies) {
            writer.i32(i);
          }
        } else {
          writer.i32(-1);
        }
        break;
      case 6 /* SELECT_CARD_CODES */:
        if (response.codes) {
          writer.i32(0);
          writer.i32(response.codes.length);
          for (const i of response.codes) {
            writer.i32(i);
          }
        } else {
          writer.i32(-1);
        }
        break;
      case 7 /* SELECT_UNSELECT_CARD */:
        if (response.index === null) {
          writer.i32(-1);
        } else {
          writer.i32(1);
          writer.i32(response.index);
        }
        break;
      case 9 /* SELECT_DISFIELD */:
      case 10 /* SELECT_PLACE */:
        for (const place of response.places) {
          writer.i8(place.player);
          writer.i8(place.location);
          writer.i8(place.sequence);
        }
        break;
      case 8 /* SELECT_CHAIN */:
        if (response.index === null) {
          writer.i32(-1);
        } else {
          writer.i32(response.index);
        }
        break;
      case 11 /* SELECT_POSITION */:
        writer.i32(response.position);
        break;
      case 13 /* SELECT_COUNTER */:
        for (const count of response.counters) {
          writer.i16(count);
        }
        break;
      case 15 /* SORT_CARD */:
        if (!response.order) {
          writer.i8(-1);
          break;
        }
        for (const i of response.order) {
          writer.i8(i);
        }
        break;
      case 16 /* ANNOUNCE_RACE */:
        let race = 0n;
        for (const r of response.races) {
          race |= r;
        }
        writer.u64(race);
        break;
      case 17 /* ANNOUNCE_ATTRIB */:
        let attribute = 0;
        for (const a of response.attributes) {
          attribute |= a;
        }
        writer.u32(attribute);
        break;
      case 18 /* ANNOUNCE_CARD */:
        writer.i32(response.card);
        break;
      case 19 /* ANNOUNCE_NUMBER */:
        writer.i32(response.value);
        break;
      case 20 /* ROCK_PAPER_SCISSORS */:
        writer.i32(response.value);
        break;
    }
    return writer.buffer.subarray(0, writer.off);
  }

  // src/vendor/ocgcore/sdk/src/type_handle.ts
  var DuelHandleSymbol = Symbol("duel-handle");

  // src/vendor/ocgcore/sdk/src/internal/utils.ts
  function makeMap(e) {
    return new Map(e);
  }

  // src/vendor/ocgcore/sdk/src/type_serialize.ts
  var ocgEffectClientModeStrings = makeMap([
    [0 /* NORMAL */, "normal"],
    [1 /* RESOLVE */, "resolve"],
    [2 /* RESET */, "reset"]
  ]);
  var ocgCardHintTypeStrings = makeMap([
    [1 /* TURN */, "turn"],
    [2 /* CARD */, "card"],
    [3 /* RACE */, "race"],
    [4 /* ATTRIBUTE */, "attribute"],
    [5 /* NUMBER */, "number"],
    [6 /* DESC_ADD */, "desc_add"],
    [7 /* DESC_REMOVE */, "desc_remove"]
  ]);
  var ocgPlayerHintTypeStrings = makeMap([
    [6 /* DESC_ADD */, "desc_add"],
    [7 /* DESC_REMOVE */, "desc_remove"]
  ]);
  var ocgMessageTypeStrings = makeMap([
    [1 /* RETRY */, "retry"],
    [2 /* HINT */, "hint"],
    [3 /* WAITING */, "waiting"],
    [4 /* START */, "start"],
    [5 /* WIN */, "win"],
    [6 /* UPDATE_DATA */, "update_data"],
    [7 /* UPDATE_CARD */, "update_card"],
    [8 /* REQUEST_DECK */, "request_deck"],
    [10 /* SELECT_BATTLECMD */, "select_battlecmd"],
    [11 /* SELECT_IDLECMD */, "select_idlecmd"],
    [12 /* SELECT_EFFECTYN */, "select_effectyn"],
    [13 /* SELECT_YESNO */, "select_yesno"],
    [14 /* SELECT_OPTION */, "select_option"],
    [15 /* SELECT_CARD */, "select_card"],
    [16 /* SELECT_CHAIN */, "select_chain"],
    [18 /* SELECT_PLACE */, "select_place"],
    [19 /* SELECT_POSITION */, "select_position"],
    [20 /* SELECT_TRIBUTE */, "select_tribute"],
    [21 /* SORT_CHAIN */, "sort_chain"],
    [22 /* SELECT_COUNTER */, "select_counter"],
    [23 /* SELECT_SUM */, "select_sum"],
    [24 /* SELECT_DISFIELD */, "select_disfield"],
    [25 /* SORT_CARD */, "sort_card"],
    [26 /* SELECT_UNSELECT_CARD */, "select_unselect_card"],
    [30 /* CONFIRM_DECKTOP */, "confirm_decktop"],
    [31 /* CONFIRM_CARDS */, "confirm_cards"],
    [32 /* SHUFFLE_DECK */, "shuffle_deck"],
    [33 /* SHUFFLE_HAND */, "shuffle_hand"],
    [34 /* REFRESH_DECK */, "refresh_deck"],
    [35 /* SWAP_GRAVE_DECK */, "swap_grave_deck"],
    [36 /* SHUFFLE_SET_CARD */, "shuffle_set_card"],
    [37 /* REVERSE_DECK */, "reverse_deck"],
    [38 /* DECK_TOP */, "deck_top"],
    [39 /* SHUFFLE_EXTRA */, "shuffle_extra"],
    [40 /* NEW_TURN */, "new_turn"],
    [41 /* NEW_PHASE */, "new_phase"],
    [42 /* CONFIRM_EXTRATOP */, "confirm_extratop"],
    [50 /* MOVE */, "move"],
    [53 /* POS_CHANGE */, "pos_change"],
    [54 /* SET */, "set"],
    [55 /* SWAP */, "swap"],
    [56 /* FIELD_DISABLED */, "field_disabled"],
    [60 /* SUMMONING */, "summoning"],
    [61 /* SUMMONED */, "summoned"],
    [62 /* SPSUMMONING */, "spsummoning"],
    [63 /* SPSUMMONED */, "spsummoned"],
    [64 /* FLIPSUMMONING */, "flipsummoning"],
    [65 /* FLIPSUMMONED */, "flipsummoned"],
    [70 /* CHAINING */, "chaining"],
    [71 /* CHAINED */, "chained"],
    [72 /* CHAIN_SOLVING */, "chain_solving"],
    [73 /* CHAIN_SOLVED */, "chain_solved"],
    [74 /* CHAIN_END */, "chain_end"],
    [75 /* CHAIN_NEGATED */, "chain_negated"],
    [76 /* CHAIN_DISABLED */, "chain_disabled"],
    [80 /* CARD_SELECTED */, "card_selected"],
    [81 /* RANDOM_SELECTED */, "random_selected"],
    [83 /* BECOME_TARGET */, "become_target"],
    [90 /* DRAW */, "draw"],
    [91 /* DAMAGE */, "damage"],
    [92 /* RECOVER */, "recover"],
    [93 /* EQUIP */, "equip"],
    [94 /* LPUPDATE */, "lpupdate"],
    [96 /* CARD_TARGET */, "card_target"],
    [97 /* CANCEL_TARGET */, "cancel_target"],
    [100 /* PAY_LPCOST */, "pay_lpcost"],
    [101 /* ADD_COUNTER */, "add_counter"],
    [102 /* REMOVE_COUNTER */, "remove_counter"],
    [110 /* ATTACK */, "attack"],
    [111 /* BATTLE */, "battle"],
    [112 /* ATTACK_DISABLED */, "attack_disabled"],
    [113 /* DAMAGE_STEP_START */, "damage_step_start"],
    [114 /* DAMAGE_STEP_END */, "damage_step_end"],
    [120 /* MISSED_EFFECT */, "missed_effect"],
    [121 /* BE_CHAIN_TARGET */, "be_chain_target"],
    [122 /* CREATE_RELATION */, "create_relation"],
    [123 /* RELEASE_RELATION */, "release_relation"],
    [130 /* TOSS_COIN */, "toss_coin"],
    [131 /* TOSS_DICE */, "toss_dice"],
    [132 /* ROCK_PAPER_SCISSORS */, "rock_paper_scissors"],
    [133 /* HAND_RES */, "hand_res"],
    [140 /* ANNOUNCE_RACE */, "announce_race"],
    [141 /* ANNOUNCE_ATTRIB */, "announce_attrib"],
    [142 /* ANNOUNCE_CARD */, "announce_card"],
    [143 /* ANNOUNCE_NUMBER */, "announce_number"],
    [160 /* CARD_HINT */, "card_hint"],
    [161 /* TAG_SWAP */, "tag_swap"],
    [162 /* RELOAD_FIELD */, "reload_field"],
    [163 /* AI_NAME */, "ai_name"],
    [164 /* SHOW_HINT */, "show_hint"],
    [165 /* PLAYER_HINT */, "player_hint"],
    [170 /* MATCH_KILL */, "match_kill"],
    [180 /* CUSTOM_MSG */, "custom_msg"],
    [190 /* REMOVE_CARDS */, "remove_cards"]
  ]);
  var responseTypeStrings = makeMap([
    [0 /* SELECT_BATTLECMD */, "select_battlecmd"],
    [1 /* SELECT_IDLECMD */, "select_idlecmd"],
    [2 /* SELECT_EFFECTYN */, "select_effectyn"],
    [3 /* SELECT_YESNO */, "select_yesno"],
    [4 /* SELECT_OPTION */, "select_option"],
    [5 /* SELECT_CARD */, "select_card"],
    [6 /* SELECT_CARD_CODES */, "select_card_codes"],
    [7 /* SELECT_UNSELECT_CARD */, "select_unselect_card"],
    [8 /* SELECT_CHAIN */, "select_chain"],
    [9 /* SELECT_DISFIELD */, "select_disfield"],
    [10 /* SELECT_PLACE */, "select_place"],
    [11 /* SELECT_POSITION */, "select_position"],
    [12 /* SELECT_TRIBUTE */, "select_tribute"],
    [13 /* SELECT_COUNTER */, "select_counter"],
    [14 /* SELECT_SUM */, "select_sum"],
    [15 /* SORT_CARD */, "sort_card"],
    [16 /* ANNOUNCE_RACE */, "announce_race"],
    [17 /* ANNOUNCE_ATTRIB */, "announce_attrib"],
    [18 /* ANNOUNCE_CARD */, "announce_card"],
    [19 /* ANNOUNCE_NUMBER */, "announce_number"],
    [20 /* ROCK_PAPER_SCISSORS */, "rock_paper_scissors"]
  ]);
  var selectBattleCMDActionStrings = makeMap([
    [0 /* SELECT_CHAIN */, "select_chain"],
    [1 /* SELECT_BATTLE */, "select_battle"],
    [2 /* TO_M2 */, "to_m2"],
    [3 /* TO_EP */, "to_ep"]
  ]);
  var selectIdleCMDActionStrings = makeMap([
    [0 /* SELECT_SUMMON */, "select_summon"],
    [1 /* SELECT_SPECIAL_SUMMON */, "select_special_summon"],
    [2 /* SELECT_POS_CHANGE */, "select_pos_change"],
    [3 /* SELECT_MONSTER_SET */, "select_monster_set"],
    [4 /* SELECT_SPELL_SET */, "select_spell_set"],
    [5 /* SELECT_ACTIVATE */, "select_activate"],
    [6 /* TO_BP */, "to_bp"],
    [7 /* TO_EP */, "to_ep"],
    [8 /* SHUFFLE */, "shuffle"]
  ]);
  var ocgQueryFlagsString = makeMap([
    [OcgQueryFlags.CODE, "code"],
    [OcgQueryFlags.POSITION, "position"],
    [OcgQueryFlags.ALIAS, "alias"],
    [OcgQueryFlags.TYPE, "type"],
    [OcgQueryFlags.LEVEL, "level"],
    [OcgQueryFlags.RANK, "rank"],
    [OcgQueryFlags.ATTRIBUTE, "attribute"],
    [OcgQueryFlags.RACE, "race"],
    [OcgQueryFlags.ATTACK, "attack"],
    [OcgQueryFlags.DEFENSE, "defense"],
    [OcgQueryFlags.BASE_ATTACK, "base_attack"],
    [OcgQueryFlags.BASE_DEFENSE, "base_defense"],
    [OcgQueryFlags.REASON, "reason"],
    [OcgQueryFlags.REASON_CARD, "reason_card"],
    [OcgQueryFlags.EQUIP_CARD, "equip_card"],
    [OcgQueryFlags.TARGET_CARD, "target_card"],
    [OcgQueryFlags.OVERLAY_CARD, "overlay_card"],
    [OcgQueryFlags.COUNTERS, "counters"],
    [OcgQueryFlags.OWNER, "owner"],
    [OcgQueryFlags.STATUS, "status"],
    [OcgQueryFlags.IS_PUBLIC, "is_public"],
    [OcgQueryFlags.LSCALE, "lscale"],
    [OcgQueryFlags.RSCALE, "rscale"],
    [OcgQueryFlags.LINK, "link"],
    [OcgQueryFlags.IS_HIDDEN, "is_hidden"],
    [OcgQueryFlags.COVER, "cover"]
  ]);
  var ocgScopeString = makeMap([
    [OcgScope.OCG, "ocg"],
    [OcgScope.TCG, "tcg"],
    [OcgScope.ANIME, "anime"],
    [OcgScope.ILLEGAL, "illegal"],
    [OcgScope.VIDEO_GAME, "video_game"],
    [OcgScope.CUSTOM, "custom"],
    [OcgScope.SPEED, "speed"],
    [OcgScope.PRERELEASE, "prerelease"],
    [OcgScope.RUSH, "rush"],
    [OcgScope.LEGEND, "legend"],
    [OcgScope.HIDDEN, "hidden"]
  ]);
  var ocgProcessResultString = makeMap([
    [OcgProcessResult.END, "end"],
    [OcgProcessResult.WAITING, "waiting"],
    [OcgProcessResult.CONTINUE, "continue"]
  ]);
  var ocgPositionString = makeMap([
    [OcgPosition.FACEUP_ATTACK, "faceup_attack"],
    [OcgPosition.FACEDOWN_ATTACK, "facedown_attack"],
    [OcgPosition.FACEUP_DEFENSE, "faceup_defense"],
    [OcgPosition.FACEDOWN_DEFENSE, "facedown_defense"],
    [OcgPosition.FACEUP, "faceup"],
    [OcgPosition.FACEDOWN, "facedown"],
    [OcgPosition.ATTACK, "attack"],
    [OcgPosition.DEFENSE, "defense"]
  ]);
  var ocgLocationString = makeMap([
    [OcgLocation.DECK, "deck"],
    [OcgLocation.HAND, "hand"],
    [OcgLocation.MZONE, "mzone"],
    [OcgLocation.SZONE, "szone"],
    [OcgLocation.GRAVE, "grave"],
    [OcgLocation.REMOVED, "removed"],
    [OcgLocation.EXTRA, "extra"],
    [OcgLocation.OVERLAY, "overlay"],
    [OcgLocation.FZONE, "fzone"],
    [OcgLocation.PZONE, "pzone"],
    [OcgLocation.ONFIELD, "onfield"],
    [OcgLocation.ALL, "all"]
  ]);
  var ocgTypeString = makeMap([
    [OcgType.MONSTER, "monster"],
    [OcgType.SPELL, "spell"],
    [OcgType.TRAP, "trap"],
    [OcgType.NORMAL, "normal"],
    [OcgType.EFFECT, "effect"],
    [OcgType.FUSION, "fusion"],
    [OcgType.RITUAL, "ritual"],
    [OcgType.TRAPMONSTER, "trapmonster"],
    [OcgType.SPIRIT, "spirit"],
    [OcgType.UNION, "union"],
    [OcgType.GEMINI, "gemini"],
    [OcgType.TUNER, "tuner"],
    [OcgType.SYNCHRO, "synchro"],
    [OcgType.TOKEN, "token"],
    [OcgType.MAXIMUM, "maximum"],
    [OcgType.QUICKPLAY, "quickplay"],
    [OcgType.CONTINUOUS, "continuous"],
    [OcgType.EQUIP, "equip"],
    [OcgType.FIELD, "field"],
    [OcgType.COUNTER, "counter"],
    [OcgType.FLIP, "flip"],
    [OcgType.TOON, "toon"],
    [OcgType.XYZ, "xyz"],
    [OcgType.PENDULUM, "pendulum"],
    [OcgType.SPSUMMON, "spsummon"],
    [OcgType.LINK, "link"]
  ]);
  var ocgAttributeString = makeMap([
    [OcgAttribute.EARTH, "earth"],
    [OcgAttribute.WATER, "water"],
    [OcgAttribute.FIRE, "fire"],
    [OcgAttribute.WIND, "wind"],
    [OcgAttribute.LIGHT, "light"],
    [OcgAttribute.DARK, "dark"],
    [OcgAttribute.DIVINE, "divine"]
  ]);
  var ocgRaceString = makeMap([
    [OcgRace.WARRIOR, "warrior"],
    [OcgRace.SPELLCASTER, "spellcaster"],
    [OcgRace.FAIRY, "fairy"],
    [OcgRace.FIEND, "fiend"],
    [OcgRace.ZOMBIE, "zombie"],
    [OcgRace.MACHINE, "machine"],
    [OcgRace.AQUA, "aqua"],
    [OcgRace.PYRO, "pyro"],
    [OcgRace.ROCK, "rock"],
    [OcgRace.WINGEDBEAST, "winged_beast"],
    [OcgRace.PLANT, "plant"],
    [OcgRace.INSECT, "insect"],
    [OcgRace.THUNDER, "thunder"],
    [OcgRace.DRAGON, "dragon"],
    [OcgRace.BEAST, "beast"],
    [OcgRace.BEASTWARRIOR, "beast_warrior"],
    [OcgRace.DINOSAUR, "dinosaur"],
    [OcgRace.FISH, "fish"],
    [OcgRace.SEASERPENT, "sea_serpent"],
    [OcgRace.REPTILE, "reptile"],
    [OcgRace.PSYCHIC, "psychic"],
    [OcgRace.DIVINE, "divine"],
    [OcgRace.CREATORGOD, "creator_god"],
    [OcgRace.WYRM, "wyrm"],
    [OcgRace.CYBERSE, "cyberse"],
    [OcgRace.ILLUSION, "illusion"],
    [OcgRace.CYBORG, "cyborg"],
    [OcgRace.MAGICALKNIGHT, "magical_knight"],
    [OcgRace.HIGHDRAGON, "high_dragon"],
    [OcgRace.OMEGAPSYCHIC, "omega_psychic"],
    [OcgRace.CELESTIALWARRIOR, "celestial_warrior"],
    [OcgRace.GALAXY, "galaxy"]
  ]);
  var ocgLinkMarkerString = makeMap([
    [OcgLinkMarker.BOTTOM_LEFT, "bottom_left"],
    [OcgLinkMarker.BOTTOM, "bottom"],
    [OcgLinkMarker.BOTTOM_RIGHT, "bottom_right"],
    [OcgLinkMarker.LEFT, "left"],
    [OcgLinkMarker.RIGHT, "right"],
    [OcgLinkMarker.TOP_LEFT, "top_left"],
    [OcgLinkMarker.TOP, "top"],
    [OcgLinkMarker.TOP_RIGHT, "top_right"]
  ]);
  var ocgRPSString = makeMap([
    [OcgRPS.SCISSORS, "scissors"],
    [OcgRPS.ROCK, "rock"],
    [OcgRPS.PAPER, "paper"]
  ]);
  var ocgDuelModeString = makeMap([
    [OcgDuelMode.TEST_MODE, "test_mode"],
    [OcgDuelMode.ATTACK_FIRST_TURN, "attack_first_turn"],
    [OcgDuelMode.USE_TRAPS_IN_NEW_CHAIN, "use_traps_in_new_chain"],
    [OcgDuelMode.SIX_STEP_BATLLE_STEP, "six_step_batlle_step"],
    [OcgDuelMode.PSEUDO_SHUFFLE, "pseudo_shuffle"],
    [
      OcgDuelMode.TRIGGER_WHEN_PRIVATE_KNOWLEDGE,
      "trigger_when_private_knowledge"
    ],
    [OcgDuelMode.SIMPLE_AI, "simple_ai"],
    [OcgDuelMode.RELAY, "relay"],
    [OcgDuelMode.OBSOLETE_IGNITION, "obsolete_ignition"],
    [OcgDuelMode.FIRST_TURN_DRAW, "first_turn_draw"],
    [OcgDuelMode.ONE_FACEUP_FIELD, "one_faceup_field"],
    [OcgDuelMode.PZONE, "pzone"],
    [OcgDuelMode.SEPARATE_PZONE, "separate_pzone"],
    [OcgDuelMode.EMZONE, "emzone"],
    [OcgDuelMode.FSX_MMZONE, "fsx_mmzone"],
    [OcgDuelMode.TRAP_MONSTERS_NOT_USE_ZONE, "trap_monsters_not_use_zone"],
    [OcgDuelMode.RETURN_TO_DECK_TRIGGERS, "return_to_extra_deck_triggers"],
    [OcgDuelMode.TRIGGER_ONLY_IN_LOCATION, "trigger_only_in_location"],
    [OcgDuelMode.SPSUMMON_ONCE_OLD_NEGATE, "spsummon_once_old_negate"],
    [OcgDuelMode.CANNOT_SUMMON_OATH_OLD, "cannot_summon_oath_old"],
    [OcgDuelMode.NO_STANDBY_PHASE, "no_standby_phase"],
    [OcgDuelMode.NO_MAIN_PHASE_2, "no_main_phase_2"],
    [OcgDuelMode.THREE_COLUMNS_FIELD, "three_columns_field"],
    [OcgDuelMode.DRAW_UNTIL_5, "draw_until_5"],
    [OcgDuelMode.NO_HAND_LIMIT, "no_hand_limit"],
    [OcgDuelMode.UNLIMITED_SUMMONS, "unlimited_summons"],
    [OcgDuelMode.INVERTED_QUICK_PRIORITY, "inverted_quick_priority"],
    [
      OcgDuelMode.EQUIP_NOT_SENT_IF_MISSING_TARGET,
      "equip_not_sent_if_missing_target"
    ],
    [OcgDuelMode.ZERO_ATK_DESTROYED, "zero_atk_destroyed"],
    [OcgDuelMode.STORE_ATTACK_REPLAYS, "store_attack_replays"],
    [
      OcgDuelMode.SINGLE_CHAIN_IN_DAMAGE_SUBSTEP,
      "single_chain_in_damage_substep"
    ],
    [OcgDuelMode.CAN_REPOS_IF_NON_SUMPLAYER, "can_repos_if_non_sumplayer"],
    [OcgDuelMode.TCG_SEGOC_NONPUBLIC, "tcg_segoc_nonpublic"],
    [OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER, "tcg_segoc_firsttrigger"],
    [OcgDuelMode.MODE_SPEED, "mode_speed"],
    [OcgDuelMode.MODE_RUSH, "mode_rush"],
    [OcgDuelMode.MODE_GOAT, "mode_goat"],
    [OcgDuelMode.MODE_MR2, "mode_mr2"],
    [OcgDuelMode.MODE_MR3, "mode_mr3"],
    [OcgDuelMode.MODE_MR4, "mode_mr4"],
    [OcgDuelMode.MODE_MR5, "mode_mr5"]
  ]);
  var ocgLogTypeString = makeMap([
    [OcgLogType.ERROR, "error"],
    [OcgLogType.FROM_SCRIPT, "from_script"],
    [OcgLogType.FOR_DEBUG, "for_debug"],
    [OcgLogType.UNDEFINED, "undefined"]
  ]);
  var ocgPhaseString = makeMap([
    [OcgPhase.DRAW, "draw"],
    [OcgPhase.STANDBY, "standby"],
    [OcgPhase.MAIN1, "main1"],
    [OcgPhase.BATTLE_START, "battle_start"],
    [OcgPhase.BATTLE_STEP, "battle_step"],
    [OcgPhase.DAMAGE, "damage"],
    [OcgPhase.DAMAGE_CAL, "damage_cal"],
    [OcgPhase.BATTLE, "battle"],
    [OcgPhase.MAIN2, "main2"],
    [OcgPhase.END, "end"]
  ]);
  var ocgHintString = makeMap([
    [OcgHintType.EVENT, "event"],
    [OcgHintType.MESSAGE, "message"],
    [OcgHintType.SELECTMSG, "selectmsg"],
    [OcgHintType.OPSELECTED, "opselected"],
    [OcgHintType.EFFECT, "effect"],
    [OcgHintType.RACE, "race"],
    [OcgHintType.ATTRIB, "attrib"],
    [OcgHintType.CODE, "code"],
    [OcgHintType.NUMBER, "number"],
    [OcgHintType.CARD, "card"],
    [OcgHintType.ZONE, "zone"]
  ]);
  var ocgHintTimingString = makeMap([
    [OcgHintTiming.DRAW_PHASE, "draw_phase"],
    [OcgHintTiming.STANDBY_PHASE, "standby_phase"],
    [OcgHintTiming.MAIN_END, "main_end"],
    [OcgHintTiming.BATTLE_START, "battle_start"],
    [OcgHintTiming.BATTLE_END, "battle_end"],
    [OcgHintTiming.END_PHASE, "end_phase"],
    [OcgHintTiming.SUMMON, "summon"],
    [OcgHintTiming.SPSUMMON, "spsummon"],
    [OcgHintTiming.FLIPSUMMON, "flipsummon"],
    [OcgHintTiming.MSET, "mset"],
    [OcgHintTiming.SSET, "sset"],
    [OcgHintTiming.POS_CHANGE, "pos_change"],
    [OcgHintTiming.ATTACK, "attack"],
    [OcgHintTiming.DAMAGE_STEP, "damage_step"],
    [OcgHintTiming.DAMAGE_CAL, "damage_cal"],
    [OcgHintTiming.CHAIN_END, "chain_end"],
    [OcgHintTiming.DRAW, "draw"],
    [OcgHintTiming.DAMAGE, "damage"],
    [OcgHintTiming.RECOVER, "recover"],
    [OcgHintTiming.DESTROY, "destroy"],
    [OcgHintTiming.REMOVE, "remove"],
    [OcgHintTiming.TOHAND, "tohand"],
    [OcgHintTiming.TODECK, "todeck"],
    [OcgHintTiming.TOGRAVE, "tograve"],
    [OcgHintTiming.BATTLE_PHASE, "battle_phase"],
    [OcgHintTiming.EQUIP, "equip"],
    [OcgHintTiming.BATTLE_STEP_END, "battle_step_end"],
    [OcgHintTiming.BATTLED, "battled"]
  ]);

  // src/vendor/ocgcore/sdk/src/opcodes.ts
  var OcgOpCode = {
    /** stack in: ... (A) (B); stack out: ... (A + B) */
    ADD: 0x4000000000000000n,
    /** stack in: ... (A) (B); stack out: ... (A - B) */
    SUB: 0x4000000100000000n,
    /** stack in: ... (A) (B); stack out: ... (A * B) */
    MUL: 0x4000000200000000n,
    /** stack in: ... (A) (B); stack out: ... (A / B) */
    DIV: 0x4000000300000000n,
    /** stack in: ... (A) (B); stack out: ... (A && B) */
    AND: 0x4000000400000000n,
    /** stack in: ... (A) (B); stack out: ... (A || B) */
    OR: 0x4000000500000000n,
    /** stack in: ... (A); stack out: ... (-A) */
    NEG: 0x4000000600000000n,
    /** stack in: ... (A); stack out: ... (!A) */
    NOT: 0x4000000700000000n,
    /** stack in: ... (A) (B); stack out: ... (A & B) */
    BAND: 0x4000000800000000n,
    /** stack in: ... (A) (B); stack out: ... (A | B) */
    BOR: 0x4000000900000000n,
    /** stack in: ... (A); stack out: ... (~A) */
    BNOT: 0x4000001000000000n,
    /** stack in: ... (A) (B); stack out: ... (A ^ B) */
    BXOR: 0x4000001100000000n,
    /** stack in: ... (A) (B); stack out: ... (A \<\< B) */
    LSHIFT: 0x4000001200000000n,
    /** stack in: ... (A) (B); stack out: ... (A \>\> B) */
    RSHIFT: 0x4000001300000000n,
    /** stack in: ...; stack out: ... */
    ALLOW_ALIASES: 0x4000001400000000n,
    /** stack in: ...; stack out: ... */
    ALLOW_TOKENS: 0x4000001500000000n,
    /** stack in: ... (A); stack out: ... (A == code) */
    ISCODE: 0x4000010000000000n,
    /** stack in: ... (A); stack out: ... (setcodes includes A) */
    ISSETCARD: 0x4000010100000000n,
    /** stack in: ... (A); stack out: ... (A == type) */
    ISTYPE: 0x4000010200000000n,
    /** stack in: ... (A); stack out: ... (A == race) */
    ISRACE: 0x4000010300000000n,
    /** stack in: ... (A); stack out: ... (A == attribute) */
    ISATTRIBUTE: 0x4000010400000000n,
    /** stack in: ...; stack out: ... (code) */
    GETCODE: 0x4000010500000000n,
    /** @deprecated Does nothing. */
    GETSETCARD: 0x4000010600000000n,
    /** stack in: ...; stack out: ... (type) */
    GETTYPE: 0x4000010700000000n,
    /** stack in: ...; stack out: ... (race) */
    GETRACE: 0x4000010800000000n,
    /** stack in: ...; stack out: ... (attribute) */
    GETATTRIBUTE: 0x4000010900000000n
  };
  var ocgOpCodeString = makeMap([
    [OcgOpCode.ADD, "add"],
    [OcgOpCode.SUB, "sub"],
    [OcgOpCode.MUL, "mul"],
    [OcgOpCode.DIV, "div"],
    [OcgOpCode.AND, "and"],
    [OcgOpCode.OR, "or"],
    [OcgOpCode.NEG, "neg"],
    [OcgOpCode.NOT, "not"],
    [OcgOpCode.BAND, "band"],
    [OcgOpCode.BOR, "bor"],
    [OcgOpCode.BNOT, "bnot"],
    [OcgOpCode.BXOR, "bxor"],
    [OcgOpCode.LSHIFT, "lshift"],
    [OcgOpCode.RSHIFT, "rshift"],
    [OcgOpCode.ALLOW_ALIASES, "allow_aliases"],
    [OcgOpCode.ALLOW_TOKENS, "allow_tokens"],
    [OcgOpCode.ISCODE, "iscode"],
    [OcgOpCode.ISSETCARD, "issetcard"],
    [OcgOpCode.ISTYPE, "istype"],
    [OcgOpCode.ISRACE, "israce"],
    [OcgOpCode.ISATTRIBUTE, "isattribute"],
    [OcgOpCode.GETCODE, "getcode"],
    [OcgOpCode.GETSETCARD, "getsetcard"],
    [OcgOpCode.GETTYPE, "gettype"],
    [OcgOpCode.GETRACE, "getrace"],
    [OcgOpCode.GETATTRIBUTE, "getattribute"]
  ]);
  function cardMatchesOpcode(card, opcodes) {
    const stack = [];
    let alias = false;
    let token = false;
    for (const opcode of opcodes) {
      switch (opcode) {
        case OcgOpCode.ADD:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(BigInt.asIntN(64, lhs + rhs));
          }
          break;
        case OcgOpCode.SUB:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(BigInt.asIntN(64, lhs - rhs));
          }
          break;
        case OcgOpCode.MUL:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(BigInt.asIntN(64, lhs * rhs));
          }
          break;
        case OcgOpCode.DIV:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(BigInt.asIntN(64, lhs / rhs));
          }
          break;
        case OcgOpCode.AND:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(lhs != 0n && rhs != 0n ? 1n : 0n);
          }
          break;
        case OcgOpCode.OR:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(lhs != 0n || rhs != 0n ? 1n : 0n);
          }
          break;
        case OcgOpCode.NEG:
          if (stack.length >= 1) {
            const val = stack.pop();
            stack.push(BigInt.asIntN(64, -val));
          }
          break;
        case OcgOpCode.NOT:
          if (stack.length >= 1) {
            const val = stack.pop();
            stack.push(val != 0n ? 0n : 1n);
          }
          break;
        case OcgOpCode.BAND:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(BigInt.asIntN(64, lhs & rhs));
          }
          break;
        case OcgOpCode.BOR:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(BigInt.asIntN(64, lhs | rhs));
          }
          break;
        case OcgOpCode.BNOT:
          if (stack.length >= 1) {
            const val = stack.pop();
            stack.push(BigInt.asIntN(64, ~val));
          }
          break;
        case OcgOpCode.BXOR:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(BigInt.asIntN(64, lhs ^ rhs));
          }
          break;
        case OcgOpCode.LSHIFT:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(BigInt.asIntN(64, lhs << rhs));
          }
          break;
        case OcgOpCode.RSHIFT:
          if (stack.length >= 2) {
            const rhs = stack.pop();
            const lhs = stack.pop();
            stack.push(BigInt.asIntN(64, lhs >> rhs));
          }
          break;
        case OcgOpCode.ALLOW_ALIASES:
          alias = true;
          break;
        case OcgOpCode.ALLOW_TOKENS:
          token = true;
          break;
        case OcgOpCode.ISCODE:
          if (stack.length >= 1) {
            const val = stack.pop();
            stack.push(BigInt(card.code) == val ? 1n : 0n);
          }
          break;
        case OcgOpCode.ISSETCARD:
          if (stack.length >= 1) {
            const val = Number(stack.pop());
            const setType = val & 4095;
            const setSubType = val & 61440;
            let ret = 0n;
            for (const set of card.setcodes) {
              if ((set & 4095) == setType && (set & 61440 & setSubType) == setSubType) {
                ret = 1n;
                break;
              }
            }
            stack.push(ret);
          }
          break;
        case OcgOpCode.ISTYPE:
          if (stack.length >= 1) {
            const val = stack.pop();
            stack.push(BigInt(card.type) & val);
          }
          break;
        case OcgOpCode.ISRACE:
          if (stack.length >= 1) {
            const val = stack.pop();
            stack.push(card.race & val);
          }
          break;
        case OcgOpCode.ISATTRIBUTE:
          if (stack.length >= 1) {
            const val = stack.pop();
            stack.push(BigInt(card.attribute) & val);
          }
          break;
        case OcgOpCode.GETCODE:
          stack.push(BigInt(card.code));
          break;
        //case OcgOpCode.GETSETCARD:
        //    break;
        case OcgOpCode.GETTYPE:
          stack.push(BigInt(card.type));
          break;
        case OcgOpCode.GETRACE:
          stack.push(card.race);
          break;
        case OcgOpCode.GETATTRIBUTE:
          stack.push(BigInt(card.attribute));
          break;
        default:
          stack.push(opcode);
          break;
      }
    }
    if (stack.length != 1 || stack[0] == 0n) {
      return false;
    }
    if (card.code == cardMarineDolphin || card.code == cardTwinkleMoss) {
      return true;
    }
    if (!alias && card.alias != 0) {
      return false;
    }
    if (!token) {
      return (card.type & (OcgType.MONSTER | OcgType.TOKEN)) != (OcgType.MONSTER | OcgType.TOKEN);
    }
    return true;
  }
  var cardMarineDolphin = 78734254;
  var cardTwinkleMoss = 13857930;

  // src/vendor/ocgcore/sdk/src/index.ts
  var OcgCoreInternal = Symbol.for("OcgCoreInternal");
  async function createCore(init) {
    if (init?.sync !== true || !init.wasmBinary) {
      throw new Error("OCG_SYNC_EMBEDDED_WASM_REQUIRED");
    }
    return await createCoreSync(init);
  }
  function allocateSetCodes(m, setcodes) {
    const setCodesArr = new Uint16Array([...setcodes, 0]);
    const setCodes = m._malloc(setCodesArr.byteLength);
    copyArray(heapAt(m.HEAP8), setCodesArr, setCodes);
    return setCodes;
  }
  async function createCoreSync({ ...init }) {
    init.locateFile ??= () => "embedded:ocgcore.sync.wasm";
    const shouldImportWasm = !init.wasmBinary && !init.locateFile;
    const [factory, wasmBinary] = await Promise.all([
      importFactorySync(),
      shouldImportWasm ? importWasmSync() : init.wasmBinary
    ]);
    if (wasmBinary) {
      init.wasmBinary = wasmBinary;
    }
    let lastCallbackId = 0;
    const callbacks = /* @__PURE__ */ new Map();
    let m = void 0;
    const heap = (offset, length) => heapAt(m.HEAP8, offset, length);
    m = await factory({
      ...createImportMethodsBase(callbacks),
      ...init,
      handleDataReader(payload, code, data) {
        const { cardReader } = callbacks.get(payload);
        const cardData = cardReader(code);
        const setCodes = cardData?.setcodes.length ? allocateSetCodes(m, cardData.setcodes) : 0;
        writeCardData(heap(data), {
          ptrSize: 4,
          ...cardData,
          setcodes: setCodes
        });
      },
      handleScriptReader(payload, duel, name) {
        const { scriptReader } = callbacks.get(payload);
        return scriptReader(name);
      }
    });
    return {
      ...createMethodsBase(m, callbacks),
      [OcgCoreInternal]: {
        module: m,
        callbacks
      },
      createDuel(options) {
        const callback = ++lastCallbackId;
        const stack = m.stackSave();
        let created = false;
        try {
          callbacks.set(callback, {
            cardReader: options.cardReader,
            errorHandler: options.errorHandler,
            scriptReader: options.scriptReader
          });
          const duelPtr = m.stackAlloc(4);
          const buf = m.stackAlloc(104);
          writeDuelOptions(heap(buf), {
            ...options,
            ptrSize: 4,
            cardReader: 0,
            cardReaderPayload: callback,
            cardReaderDone: 0,
            cardReaderDonePayload: 0,
            errorHandler: 0,
            errorHandlerPayload: callback,
            scriptReader: 0,
            scriptReaderPayload: callback,
            enableUnsafeLibraries: false
          });
          const res = m._ocgapiCreateDuel(duelPtr, buf);
          if (res != 0) {
            return null;
          }
          const handle = m.getValue(duelPtr, "i32");
          created = true;
          return { [DuelHandleSymbol]: { handle, callback } };
        } finally {
          m.stackRestore(stack);
          if (!created) callbacks.delete(callback);
        }
      },
      duelNewCard({ [DuelHandleSymbol]: { handle } }, cardInfo) {
        const stack = m.stackSave();
        try {
          const buf = m.stackAlloc(24);
          writeNewCardInfo(heap(buf), cardInfo);
          m._ocgapiDuelNewCard(handle, buf);
        } finally {
          m.stackRestore(stack);
        }
      },
      startDuel({ [DuelHandleSymbol]: { handle } }) {
        m._ocgapiStartDuel(handle);
      },
      duelProcess({ [DuelHandleSymbol]: { handle } }) {
        return m._ocgapiDuelProcess(handle);
      },
      loadScript({ [DuelHandleSymbol]: { handle } }, name, content) {
        const stack = m.stackSave();
        let contentPtr = 0;
        try {
          const contentLength = m.lengthBytesUTF8(content);
          contentPtr = m._malloc(contentLength + 1);
          if (!contentPtr) throw new Error("OCG_SCRIPT_ALLOCATION_FAILED");
          m.stringToUTF8(content, contentPtr, contentLength + 1);
          const nameLength = m.lengthBytesUTF8(name);
          const namePtr = m.stackAlloc(nameLength + 1);
          m.stringToUTF8(name, namePtr, nameLength + 1);
          return m._ocgapiLoadScript(handle, contentPtr, contentLength, namePtr) == 1;
        } finally {
          try {
            if (contentPtr) m._free(contentPtr);
          } finally {
            m.stackRestore(stack);
          }
        }
      }
    };
  }
  function createImportMethodsBase(callbacks) {
    return {
      print(str) {
        console.log(str);
      },
      printErr(str) {
        console.error(str);
      },
      handleLogHandler(payload, message, type) {
        const { errorHandler } = callbacks.get(payload);
        errorHandler?.(type, message);
      }
    };
  }
  function createMethodsBase(m, callbacks) {
    const heap = (offset, length) => heapAt(m.HEAP8, offset, length);
    return {
      getVersion() {
        const stack = m.stackSave();
        const majorPtr = m.stackAlloc(4);
        const minorPtr = m.stackAlloc(4);
        const t = m.getValue(majorPtr, "i32");
        try {
          m._ocgapiGetVersion(majorPtr, minorPtr);
          return [
            m.getValue(majorPtr, "i32"),
            m.getValue(minorPtr, "i32")
          ];
        } finally {
          m.stackRestore(stack);
        }
      },
      destroyDuel({ [DuelHandleSymbol]: { handle, callback } }) {
        if (!callbacks.has(callback)) return;
        try {
          m._ocgapiDestroyDuel(handle);
        } finally {
          callbacks.delete(callback);
        }
      },
      duelGetMessage({ [DuelHandleSymbol]: { handle } }) {
        const stack = m.stackSave();
        const lenPtr = m.stackAlloc(4);
        const buffer = m._ocgapiDuelGetMessage(handle, lenPtr);
        const bufferLength = m.getValue(lenPtr, "i32");
        m.stackRestore(stack);
        const reader = new BufferReader(
          new DataView(m.HEAP8.buffer, buffer, bufferLength)
        );
        const messages = [];
        while (reader.avail > 0) {
          const length = reader.i32();
          const subReader = reader.sub(length);
          const message = readMessage(subReader);
          if (!message) {
            subReader.reset();
            throw new Error(`OCG_UNSUPPORTED_MESSAGE:${subReader.u8()}`);
          }
          if (subReader.avail !== 0) {
            throw new Error(`OCG_MESSAGE_TRAILING_BYTES:${message.type}:${subReader.avail}`);
          }
          messages.push(message);
        }
        return messages;
      },
      duelSetResponse({ [DuelHandleSymbol]: { handle } }, response) {
        const buffer = createResponse(response);
        const stack = m.stackSave();
        const bufferPtr = m.stackAlloc(buffer.length);
        m.HEAPU8.set(buffer, bufferPtr);
        try {
          m._ocgapiDuelSetResponse(handle, bufferPtr, buffer.length);
        } finally {
          m.stackRestore(stack);
        }
      },
      duelQueryCount({ [DuelHandleSymbol]: { handle } }, team, location) {
        return m._ocgapiDuelQueryCount(handle, team, location);
      },
      duelQuery({ [DuelHandleSymbol]: { handle } }, query) {
        const queryBuffer = new BufferWriter(6 * 4, true);
        queryBuffer.u32(query.flags);
        queryBuffer.u8(query.controller);
        queryBuffer.u32(query.location);
        queryBuffer.u32(query.sequence);
        queryBuffer.u32(query.overlaySequence ?? 0);
        const stack = m.stackSave();
        try {
          const queryData = queryBuffer.get(4);
          const queryPtr = m.stackAlloc(queryData.byteLength);
          m.HEAP8.set(queryData, queryPtr);
          const lenPtr = m.stackAlloc(4);
          const buffer = m._ocgapiDuelQuery(handle, lenPtr, queryPtr);
          const bufferLength = m.getValue(lenPtr, "i32");
          const reader = new BufferReader(heap(buffer, bufferLength));
          return readQuery(reader);
        } finally {
          m.stackRestore(stack);
        }
      },
      duelQueryLocation({ [DuelHandleSymbol]: { handle } }, query) {
        const queryBuffer = new BufferWriter(6 * 4, true);
        queryBuffer.u32(query.flags);
        queryBuffer.u8(query.controller);
        queryBuffer.u32(query.location);
        queryBuffer.u32(0);
        queryBuffer.u32(0);
        const stack = m.stackSave();
        try {
          const queryData = queryBuffer.get(4);
          const queryPtr = m.stackAlloc(queryData.byteLength);
          m.HEAP8.set(queryData, queryPtr);
          const lenPtr = m.stackAlloc(4);
          const buffer = m._ocgapiDuelQueryLocation(handle, lenPtr, queryPtr);
          const bufferLength = m.getValue(lenPtr, "i32");
          const reader = new BufferReader(heap(buffer, bufferLength));
          return readQueryLocation(reader);
        } finally {
          m.stackRestore(stack);
        }
      },
      duelQueryField({ [DuelHandleSymbol]: { handle } }) {
        const stack = m.stackSave();
        try {
          const lenPtr = m.stackAlloc(4);
          const buffer = m._ocgapiDuelQueryField(handle, lenPtr);
          const bufferLength = m.getValue(lenPtr, "i32");
          const reader = new BufferReader(heap(buffer, bufferLength));
          return readField(reader);
        } finally {
          m.stackRestore(stack);
        }
      }
    };
  }
  function heapAt(heap, offset = 0, length = -1) {
    return new DataView(
      heap.buffer,
      heap.byteOffset + offset,
      length < 0 ? heap.length - offset : length
    );
  }
  function copyArray(view, x, off) {
    if (x instanceof Uint16Array) {
      x.forEach((v, i) => view.setUint16(off + i * 2, v, true));
    } else if (x instanceof Uint32Array) {
      x.forEach((v, i) => view.setUint32(off + i * 4, v, true));
    } else if (x instanceof BigUint64Array) {
      x.forEach((v, i) => view.setBigUint64(off + i * 4, v, true));
    } else if (x instanceof Int16Array) {
      x.forEach((v, i) => view.setInt16(off + i * 2, v, true));
    } else if (x instanceof Int32Array) {
      x.forEach((v, i) => view.setInt32(off + i * 4, v, true));
    } else if (x instanceof BigInt64Array) {
      x.forEach((v, i) => view.setBigInt64(off + i * 4, v, true));
    }
  }
  async function importFactorySync() {
    return (await Promise.resolve().then(() => (init_ocgcore_sync(), ocgcore_sync_exports))).default;
  }
  async function importWasmSync() {
    throw new Error("OCG_EXTERNAL_OR_JSPI_LOADER_DISABLED");
  }

  // src/vendor/ocgcore/sdk/entry.ts
  var sdk = Object.freeze({ ...src_exports, default: createCore, createCore });
  globalThis.YGOOCGCoreSDK = sdk;
  var entry_default = createCore;
})();

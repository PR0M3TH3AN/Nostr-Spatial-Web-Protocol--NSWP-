// What holds for the Library on the wrist and its keys holds with the Build tab as well.
import {vi} from "vitest";
vi.hoisted(()=>{vi.stubGlobal("__buildMode",true);});
import "./library-panel.test.js";
import "./library-keys.test.js";

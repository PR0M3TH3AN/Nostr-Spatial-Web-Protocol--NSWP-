// Which face a finish of the Library goes on, with the Build tab in the same build.
import {vi} from "vitest";
vi.hoisted(()=>{vi.stubGlobal("__buildMode",true);});
import "./library-target.test.js";

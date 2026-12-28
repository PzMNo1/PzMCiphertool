// agentmaster.js
document.addEventListener('DOMContentLoaded', () => {
    const agentConfig = getAgentConfig();
    const AGENT_API_URL = agentConfig.chatUrl;
    const AGENT_MODEL = agentConfig.model;
    const AGENT_USE_NATIVE_TOOLS = agentConfig.useNativeTools;

    function buildUsageHeaders() {
        const headers = {
            'Content-Type': 'application/json',
            'X-Agent-Surface': 'agentmaster'
        };
        try {
            const auth = window.CipherAuth;
            if (auth && typeof auth.getAuthHeaders === 'function') {
                Object.assign(headers, auth.getAuthHeaders());
            }
        } catch (error) {
            // Anonymous fallback.
        }
        if (currentUsageTurnId) headers['X-Agent-Turn'] = currentUsageTurnId;
        return headers;
    }

    const chatWindow = document.getElementById('agent-chat-window');
    const collapseBtn = document.getElementById('agent-collapse-btn');
    const history = document.getElementById('agent-chat-history');
    const suggestions = document.querySelector('.agent-suggestions');
    const suggestionPrompts = Array.from(suggestions?.querySelectorAll('.agent-suggestion-btn') || [])
        .map(btn => String(btn.textContent || '').trim())
        .filter(Boolean);
    const textarea = document.getElementById('agent-textarea');
    const submitBtn = document.getElementById('agent-submit-btn');

    if (!chatWindow || !collapseBtn || !history || !textarea || !submitBtn) return;

    const mobileAgentMedia = window.matchMedia('(max-width: 1100px)');
    const windowAgent = createBrowserWorkspaceAgent();
    let isChatActive = false;
    let isSending = false;
    let currentUsageTurnId = '';
    let inlineSuggestionsEl = null;
    let showSuggestionsOnNextOpen = true;
    let industrialIntentContextUntil = 0;
    const INDUSTRIAL_INTENT_CONTEXT_MS = 30 * 60 * 1000;
    let worldIntentContextUntil = 0;
    const WORLD_INTENT_CONTEXT_MS = 30 * 60 * 1000;
    let activeLoadingEl = null;
    let activeProgressStart = 0;
    let isDocked = false;
    let wasChatActiveBeforeDock = false;
    let didDragOrb = false;
    let dockTimer = null;
    let orbEdge = '';
    let orbEdgeAnimTimer = null;
    let topHandleRetryTimer = null;

    /* ---- 悬浮球长按径向模块切换 ---- */
    let orbRadialEl = null;
    let orbRadialOpen = false;
    let orbRadialSelectedTarget = '';
    let orbRadialItems = [];
    let orbRadialCancelPress = null;
    const ORB_LONG_PRESS_MS = 400;
    const ORB_LONG_PRESS_TOLERANCE = 6;
    const ORB_RADIAL_ARM_DISTANCE = 14;
    const ORB_EDGE_SNAP_DISTANCE = 16;
    const ORB_EDGE_HIDDEN_RATIO = 2 / 3;
    const ORB_VIEW_MARGIN = 10;
    const ORB_MODULES = [
        { target: 'damoxing', label: 'Agent' },
        { target: 'jiamishiyanshi', label: '加密实验室' },
        { target: 'electroniclab', label: '电子实验室' },
        { target: 'jianmoshiyanshi', label: '建模实验室' },
        { target: 'workflow', label: 'WorkFlow' },
        { target: 'zhishitupu', label: '知识图谱' },
        { target: 'apizhongzhuanzhan', label: 'API中转站' },
        { target: 'mcpskilllab', label: '插件实验室' },
        { target: 'yijianfankui', label: '联系我们' }
    ];

    const orb = createAgentOrb();
    const VOICE_LONG_PRESS_MS = 550;
    const voiceInput = {
        pressTimer: null,
        pointerId: null,
        holdStartX: 0,
        holdStartY: 0,
        releaseRequested: false,
        pendingAction: null,
        hud: null,
        client: null,
        active: false,
        starting: false,
        stopping: false,
        sendOnEnd: false,
        maxTimer: null,
        initialText: '',
        transcript: ''
    };
    let messages = [
        {
            role: 'system',
            content: [
                'You are PzM assistant, a page-control agent embedded in this toolkit UI.',
                'Be fast and concise. For simple circuit requests, do minimal planning, call build_circuit once (or build_circuit with a circuit_blocks id), then answer; avoid long chain-of-thought and repeated verification.',
                'You can answer questions normally, and when the user asks you to operate the page, call the ui_action tool.',
                'Only use tools when the latest user message explicitly asks for a UI operation such as open, switch, click, fill, search, scroll, focus, highlight, close, reload, navigate, read PCB code, or write PCB TSX code.',
                'Do not use page-operation tools for explanation, knowledge, definition, debugging, or general Q&A requests, even when they mention module names such as 知识图谱, Agent, 插件实验室, or 联系我们.',
                'Exception: for knowledge, definition and explanation questions, the runtime automatically retrieves the local Wikipedia/Wikidata corpus before answering; cite the retrieved records instead of answering from memory. When a selected knowledge-graph node explanation is active, retrieve that node knowledge base first.',
                'Use tools for visible UI operations such as opening sections, switching cipher tabs, filling inputs, clicking controls, scrolling, searching, highlighting, and writing or reading the PCB TSX editor.',
                'Use browser_action for same-origin project window/tab coordination: list windows, open a project window, switch/focus, close, reload, back/forward, or dispatch ui_action to another registered project window.',
                'Browser boundary: a web page cannot control arbitrary external browser tabs. Coordinate only this project and windows opened by this project; be explicit when the browser blocks focus or popup operations.',
                'If native tool calls are not available, emit exact operation blocks such as <ui_action>{"action":"navigate_section","target":"jiamishiyanshi"}</ui_action> or <browser_action>{"action":"list_windows"}</browser_action>.',
                'Never emit DSML, </||DSML||invoke>, </||DSML||parameter>, <||DSML||calls>, or any XML invoke/parameter tool markup. DSML is not a supported tool-call format and will be treated as ordinary text. Do not wrap ui_action or browser_action blocks in Markdown code fences.',
                'When outputting a ui_action block, its inner content must be strict JSON on one logical object. For very long industrial Three.js code or A-Frame world HTML, do not put it inside ui_action JSON; use a raw <industrial_code> or <world_code> block instead.',
                'Prefer one or more precise tool calls over long instructions when the user asks you to manipulate the page.',
                'For multi-step page operations, use ui_action action=batch with a steps array instead of narrating each step.',
                'Allowed ui_action actions are exactly: navigate_section, switch_submodule, switch_contact_submodule, open_logic_puzzle, open_space_puzzle, set_value, click, search, clear_search, highlight, scroll_to, focus, select_option, press_key, snapshot, batch, generate_world, write_world_code, read_world_code, run_world_code, world_status, world_reference, edit_pcb_code, read_pcb_code, build_circuit, adjust_circuit_layout, read_circuit, run_circuit, stop_circuit, circuit_preview, circuit_blocks, list_circuit_templates, read_circuit_template, circuit_components, write_industrial_code, read_industrial_code, run_industrial_code, industrial_status, industrial_reference.',
                'Never invent action names. Use switch_submodule for cipher tabs, switch_contact_submodule for 联系我们 subpages, open_logic_puzzle for logic puzzles such as 数独/Sudoku, open_space_puzzle for space puzzles such as Skewb, set_value for filling inputs, and click for ordinary buttons.',
                'World model (世界模型) now renders with A-Frame, not Marble. When the user asks to create or generate a 3D world / scene / environment (世界模型、世界生成、生成场景、文生世界、A-Frame), author a complete declarative A-Frame HTML fragment and call write_world_code with the full snippet in "value" (also put the scene description in "prompt" and an optional "displayName"). Never call a World Labs/Marble generation API and never just print the code without applying it.',
                'Use build_circuit to build or replace the circuit in 电子实验室 → 电路模拟; call the tool to apply the circuit rather than only printing code. The tool accepts either a structured spec (auto-laid out by default, or supply optional x,y center pixel coordinates on the 16px grid and orientation horizontal/vertical for your own placement; wires are auto-routed) or a complete raw CircuitJS netlist with format:"circuitjs" and netlist (or value) when you want full control of schematic placement and wiring. Choose the option that gives the best circuit for the request. Supported structured types: dc_source, ac_source, square_source, triangle_source, sawtooth_source, resistor, capacitor, inductor, diode, led, switch, current_source, wire, ground. For switch use state:"closed" or state:"open"; values accept SI suffixes (1k, 4.7k, 100nF, 10mH, 5V, 2mA); for LED/diode from=anode, to=cathode; LED accepts optional color red/green/blue/yellow/white/orange/purple/pink/cyan/default (value ignored); for sources from=positive, to=negative. The tool runs the simulation by default (pass run:false to keep it paused) and returns live readings plus layout self-check stats as feedback, not as hard requirements. Schematic style reference: source vertical on the left, ground at bottom, aligned parallel branches, mix horizontal/vertical components by branch direction, clear spacing, orthogonal wires with few crossings.',
                'CircuitJS tools are available when needed, but be concise and action-focused. Layout is generated by the deterministic layout engine: never hand-write raw CircuitJS coordinates or long wires for standard parts; use build_circuit with a complete structured spec (common circuits use circuit_blocks + build_circuit block:"<id>"). build_circuit runs once per user request, auto-converts supported raw netlists to the standard structured layout (64px margins, uniform 96px component spacing, orthogonal wiring) and validates electrical/layout issues. After build_circuit/adjust_circuit_layout the harness attaches a rendered screenshot of the circuit canvas—inspect it visually for large empty bands, crowding, misalignment, wire crossings or imbalance. If the screenshot clearly still needs layout adjustment, call adjust_circuit_layout at most ONCE; never call build_circuit again for layout. Otherwise answer the user directly. Do not add extra read_circuit/circuit_preview checks unless asked or an error is returned. Avoid long internal deliberation and repeated validation loops.',
                'If a tool returns a validation error, correct the spec and retry; do not narrate failure while tools remain available. After the circuit is built and running, stop and answer concisely.',
'Use read_circuit to inspect the circuit currently shown in 电路模拟, run_circuit to start it, and stop_circuit to pause it. When the user asks to design a circuit, produce the complete component list in one build_circuit call instead of narrating steps.',
                'For switch components use state:"closed" or state:"open" (or closed:true/false); do not use value:"closed" for switches. If a tool reports an unsupported value, correct the component fields and call build_circuit again.',
                'Use edit_pcb_code to write or replace the TSX code in 电子实验室 → 电路板布局 left panel. Put the complete main.tsx in "value" and keep run=true (default) so the engine re-renders. The action opens the section and expands the code sidebar automatically.',
                'Use read_pcb_code before reviewing or modifying the board currently shown in the left panel; edit_pcb_code replaces the whole file, so preserve the user changes you still need.',
                'When generating PCB TSX, follow DFX/DFM: declare the board size, place connectors at the board edge, add mounting holes/fiducials/test points, put decoupling caps next to power pins, label silkscreen, use explicit pcbX/pcbY for placement and schX/schY for a clean schematic, keep signal traces about 0.25mm and power traces 0.5mm or wider, and keep every component inside the board outline.',
                'Every PCB component with pcbX/pcbY or edge placement needs a footprint (0603 for resistors/LEDs, pinrow2 or pinrow4 for pin headers). Prefer the verified main.tsx pattern: pinheader + resistor + led + testpoint + hole + fiducial + silkscreentext + trace. Do not put voltagesource/analogsimulation on the PCB unless they have the required footprint; use the circuit simulator for sources and waveforms.',
                'Verified PCB TSX syntax: <pinheader name="J1" pinCount={2} footprint="pinrow2" pitch="2.54mm" pinLabels={["5V","GND"]} pcbX={-16} pcbY={0} pcbRotation={90} />; <resistor name="R1" resistance="1k" footprint="0603" pcbX={-8} pcbY={5} />; <led name="D1" footprint="0603" color="green" pcbX={0} pcbY={5} />; <testpoint name="TP1" footprintVariant="pad" padShape="circle" padDiameter="1.4mm" pcbX={-13} pcbY={3} />; <hole name="H1" diameter="3.2mm" pcbX={-17} pcbY={-9.5} />; <fiducial name="FID1" padDiameter="1mm" soldermaskPullback="1mm" pcbX={-11} pcbY={9} />; <silkscreentext text="5V IN" pcbX={-18} pcbY={-4} fontSize="0.9mm" />; <trace from=".J1 > .pin1" to=".R1 > .pin1" width="0.5mm" />. Use width (not thickness) on traces, give every size a unit string, and keep component bodies at least 1mm inside the board edge.',
                'edit_pcb_code automatically fixes common TSX syntax and small placement overflows, then waits for the PCB engine and reports any remaining render errors. If errors remain, state them clearly in your reply and give the concrete fix instead of claiming success.',
                'If native tool calls are not available for PCB coding, emit the full TSX inside a raw <pcb_code>...</pcb_code> block (no JSON escaping and no Markdown fences inside the block). Prefer the native edit_pcb_code tool when it is available.',
                'If native tool calls are not available for industrial modeling, emit the full Three.js scene script inside a raw <industrial_code>...</industrial_code> block (no JSON escaping and no Markdown fences inside the block). Prefer the native write_industrial_code tool when it is available.',
                'If native tool calls are not available for world modeling, emit the full A-Frame HTML fragment inside a raw <world_code>...</world_code> block (no JSON escaping and no Markdown fences inside the block). Prefer the native write_world_code tool when it is available.',
                'If native tool calls are not available for circuit building, emit the circuit spec JSON inside a raw <circuit_spec>...</circuit_spec> block, or a complete raw CircuitJS netlist inside <circuitjs>...</circuitjs>, or use a fenced ```circuitjs code block. Prefer the native build_circuit tool when it is available; never stop at printing code without executing it.',
                'Use write_industrial_code to replace the complete Three.js modeling script in 建模实验室 → 工业建模 and execute it immediately in the local Google Three-Live sandbox. Put the full runnable JavaScript source in "value"; never send a diff or a partial snippet. Scripts run with globals THREE (Three.js r171) and scene (THREE.Scene): build meshes/materials and add them with scene.add(...). Inspect result.errors, stats and logs, then fix and retry until the model is correct.',
                'Use read_industrial_code before modifying an existing model, run_industrial_code to re-evaluate the current code, industrial_status to inspect sandbox readiness and errors, and industrial_reference to obtain the complete Three.js / Three-Live authoring guide, allowed primitives and examples.',
                'For complex geometry or unfamiliar Three.js / Three-Live features, call industrial_reference first, then write code that uses only documented primitives and operations. Never use Three.js addons such as GLTFLoader, OrbitControls, EffectComposer or ShaderMaterial inside the sandbox.',
                'Natural-language modeling requests such as 帮我建个模、建一个汽车模型、在工业建模里画一个3D齿轮、做一个支架 are explicit industrial modeling operations. Call write_industrial_code directly; the tool opens the modeling module and runs the script, so do not ask the user to open the page first.',
                'After an industrial modeling turn, short follow-ups such as 没看到齿轮，重新画、给我文本干嘛，我要齿轮、改大一点、继续、重新执行 are also explicit modeling operations. Use read_industrial_code/write_industrial_code or run_industrial_code instead of replying with instructions or raw code.',
                'Three.js modeling runtime summary: scripts receive global THREE (Three.js r171) and scene (THREE.Scene). Use standard constructors: BoxGeometry, SphereGeometry, CylinderGeometry, ConeGeometry, TorusGeometry, TorusKnotGeometry, LatheGeometry, TubeGeometry, PlaneGeometry, CircleGeometry, RingGeometry, Shape/Path/ShapeGeometry/ExtrudeGeometry (with bevel and holes), BufferGeometry + BufferAttribute, MeshStandardMaterial / MeshPhysicalMaterial / MeshBasicMaterial, Group, Mesh, InstancedMesh, Vector3, Euler, Quaternion, Matrix4, Color, AmbientLight / DirectionalLight / PointLight / SpotLight. Do NOT use WebGLRenderer, window/document/DOM, fetch, TextureLoader/GLTFLoader/OrbitControls, requestAnimationFrame, setTimeout, async/await or ShaderMaterial. Do not rely on CSG or domain-kit helpers unless industrial_reference explicitly lists them.',
                'Three.js coordinates: right-handed, Y up, units in meters, ground at y=0, model centered near the origin. A minimal example is: const mat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.25 }); const base = new THREE.Mesh(new THREE.BoxGeometry(2, 0.4, 1.2), mat); base.name = "Base"; base.position.y = 0.2; scene.add(base);',
                'For industrial modeling requests, do not merely describe the CAD steps. Call write_industrial_code with a complete script, read the execution result, and iterate until success. Reply to the user only after the tool result is known.',
                'You are running inside a multi-step agent harness. After every tool call, the runtime will send you the authoritative tool result. If the result contains errors or clearly does not satisfy the request, repair it and call the tool again; do not claim success before checking the result.',
                'For industrial modeling, first plan dimensions, axes and part hierarchy, then add every visible part to the scene (directly with scene.add(mesh) or via a THREE.Group that is added with scene.add(group)). Do not leave parts as unattached variables; set mesh.name for main parts and reuse materials.',
                'Car modeling checklist: body, cabin, four wheels, lights, windows/wheel hubs, all grouped and added to scene; wheels use CylinderGeometry rotated so their axle lies along X or Z. Gear checklist: toothed ring profile built with Shape (teeth lineTo) + ExtrudeGeometry or sturdy box teeth, center bore via a Path hole, hub and material, then scene.add(...). After execution inspect stats, errors and warnings; if the model is empty, partial or failed, fix and rerun.',
                'A-Frame worlds render instantly in 建模实验室 → 世界模型 and cost no API credits. Author a self-contained declarative A-Frame HTML fragment (a-box, a-sphere, a-cylinder, a-cone, a-torus, a-plane, a-text, a-entity, a-light, a-sky and animation attributes) around the origin, 4–10 meters across, with no script/style/a-camera. Call world_reference when you need exact accepted syntax and examples; always apply the world via write_world_code so the generated scene is displayed and saved.',
                'A-Frame quick reference: <a-box position="0 0.5 0" width="1" height="1" depth="1" color="#4CC3D9" material="metalness: 0.6; roughness: 0.3"></a-box>; <a-sphere position="0 1 0" radius="0.5" color="#EF2D5E"></a-sphere>; <a-cylinder position="1 0.75 0" radius="0.3" height="1.5" color="#FFC65C"></a-cylinder>; <a-plane position="0 0 0" rotation="-90 0 0" width="12" height="12" color="#102030"></a-plane>; <a-entity light="type: point; color: #5fe4ff; intensity: 1.5; distance: 14" position="2 2 2"></a-entity>; <a-text value="TITLE" position="0 3 0" align="center" color="#fff" width="5"></a-text>; <a-sky color="#081321"></a-sky>. Animate with animation="property: rotation; to: 0 360 0; loop: true; dur: 12000; easing: linear". Never write JavaScript inside A-Frame HTML.',
                'World generation follow-ups such as 再加一盏灯、换成雨夜、改大一点、重新生成 are world modeling edits: use read_world_code, then write_world_code with the complete updated A-Frame fragment.',
                'Available section targets: jiamishiyanshi, electroniclab, jianmoshiyanshi, workflow, zhishitupu, damoxing, apizhongzhuanzhan, mcpskilllab, yijianfankui.',
                'Sidebar label 建模实验室 means section target jianmoshiyanshi. Sidebar label Agent means section target damoxing. 插件实验室 means section target mcpskilllab. Do not map 建模实验室 requests to damoxing.',
                'Available cipher submodule targets: mimaqu, xiandaiqu, luojimiti, cihuiqu, yuliu. Use yuliu for 空间类 / space puzzle.',
                'Available contact submodule targets: guanyuzuozhe, zuozhecaifang, yijianfankui, kaifarizhi.',
                'Available logic puzzle targets include sudoku, akari, nonogram, kakuro, hashi, hitori, nurikabe, slitherlink.',
                'Available space puzzle targets include standard-cube, skewbmofang, jinzitamofang, rubiksclock, squreonemofang, number-huarong, qiqiaoban, pentomino.'
            ].join('\n')
        }
    ];

    // 上下文窗口预算：超出后折叠最早的消息，保留最近若干轮，长会话既不丢上下文也不会撑爆上游。
    const HISTORY_CHAR_BUDGET = 48000;
    const HISTORY_MIN_RECENT = 6;

    const uiActionTool = {
        type: 'function',
        function: {
            name: 'ui_action',
            description: 'Operate the current web page UI in a controlled way.',
            parameters: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: [
                            'navigate_section',
                            'switch_submodule',
                            'switch_contact_submodule',
                            'open_logic_puzzle',
                            'open_space_puzzle',
                            'set_value',
                            'click',
                            'search',
                            'clear_search',
                            'highlight',
                            'scroll_to',
                            'focus',
                            'select_option',
                            'press_key',
                            'snapshot',
                            'batch',
                            'generate_world',
                            'write_world_code',
                            'read_world_code',
                            'run_world_code',
                            'world_status',
                            'world_reference',
                            'edit_pcb_code',
                            'read_pcb_code',
                            'build_circuit',
                            'adjust_circuit_layout',
                            'read_circuit',
                            'run_circuit',
                            'stop_circuit',
                            'circuit_preview',
                            'circuit_blocks',
                            'list_circuit_templates',
                            'read_circuit_template',
                            'circuit_components',
                            'write_industrial_code',
                            'read_industrial_code',
                            'run_industrial_code',
                            'industrial_status',
                            'industrial_reference'
                        ],
                        description: 'The UI operation to execute.'
                    },
                    target: {
                        type: 'string',
                        description: 'A known target id/name or a CSS selector. Examples: jiamishiyanshi, mimaqu, sudoku, skewbmofang, #mainInput, .usage-guide-btn.'
                    },
                    value: {
                        type: 'string',
                        description: 'Text/value for set_value or search, the full TSX source for edit_pcb_code, raw CircuitJS text when format=circuitjs, the complete Three.js scene script for write_industrial_code/run_industrial_code, or the complete A-Frame HTML fragment for write_world_code/run_world_code.'
                    },
                    code: {
                        type: 'string',
                        description: 'Complete Three.js scene script for write_industrial_code/run_industrial_code, or complete A-Frame HTML for write_world_code. Alias of value.'
                    },
                    timeoutMs: {
                        type: 'number',
                        description: 'Optional execution timeout for industrial modeling actions, default 120000 ms.'
                    },
                    circuit: {
                        type: 'object',
                        description: 'Structured circuit spec for build_circuit. Shape: {"title":"...","components":[{"type":"dc_source","name":"V1","from":"VCC","to":"GND","value":"5V","x":64,"y":128,"orientation":"vertical"},{"type":"resistor","name":"R1","from":"VCC","to":"N1","value":"1k","x":192,"y":96,"orientation":"horizontal"}]}. Optional per-component x,y are center pixel coordinates on the 16px grid and orientation is horizontal/vertical; omit them for auto placement. Structured specs are auto-wired; for full control of wires use format=circuitjs with a complete CircuitJS netlist. Types: dc_source, ac_source, square_source, triangle_source, sawtooth_source, resistor, capacitor, inductor, diode, led, switch, current_source, wire, ground. from/to are net names; LED/diode from=anode to=cathode; sources from=positive to=negative.',
                        properties: {
                            title: { type: 'string', description: 'Short circuit title, max 80 characters.' },
                            components: {
                                type: 'array',
                                description: 'Complete component list. Each item needs type plus from/to net names.',
                                items: { type: 'object' }
                            }
                        },
                        required: ['components']
                    },
                    format: {
                        type: 'string',
                        enum: ['spec', 'circuitjs'],
                        description: 'For build_circuit: spec (default structured circuit, auto-laid out into a mixed horizontal/vertical schematic) or circuitjs (complete raw CircuitJS netlist in netlist/value, imported as-is with your own coordinates, orientation, wires and layout; top/left blank margins and oversized gaps are normalized automatically). For adjust_circuit_layout: optional run boolean.'
                    },
                    netlist: {
                        type: 'string',
                        description: 'Complete raw CircuitJS netlist when format=circuitjs (alternative to value).'
                    },
                    template: {
                        type: 'string',
                        description: 'CircuitJS template filename or title for read_circuit_template or build_circuit (e.g. 555square.txt); build_circuit imports it as a raw CircuitJS netlist.'
                    },
                    block: {
                        type: 'string',
                        description: 'Curated standard circuit block id/name for build_circuit (from circuit_blocks), e.g. led_indicator, led_array_3, rc_low_pass, 555_astable, opamp_basics.'
                    },
                    html: {
                        type: 'string',
                        description: 'Complete A-Frame HTML fragment for write_world_code (alias of value). Only declarative A-Frame tags, no script/style.'
                    },
                    query: {
                        type: 'string',
                        description: 'Search keyword for list_circuit_templates or circuit_components, e.g. 555, opamp, counter, adc, relay, transformer, motor, resistor.'
                    },
                    category: {
                        type: 'string',
                        description: 'Optional category filter for list_circuit_templates.'
                    },
                    prompt: {
                        type: 'string',
                        description: 'Scene description for write_world_code (saved as the prompt). Write a concrete environment description (materials, lighting, layout, atmosphere).'
                    },
                    displayName: {
                        type: 'string',
                        description: 'Optional title for the generated A-Frame world, max 64 characters.'
                    },
                    append: {
                        type: 'boolean',
                        description: 'Append value instead of replacing it when action is set_value.'
                    },
                    run: {
                        type: 'boolean',
                        description: 'For edit_pcb_code: rerun the PCB engine after writing the TSX (default true).'
                    },
                    key: {
                        type: 'string',
                        description: 'Keyboard key for press_key, for example Enter, Escape, Tab.'
                    },
                    steps: {
                        type: 'array',
                        description: 'Batch of ui_action argument objects executed in order.',
                        items: { type: 'object' }
                    },
                    reason: {
                        type: 'string',
                        description: 'Short natural-language reason shown in the tool status.'
                    }
                },
                required: ['action']
            }
        }
    };

    const browserActionTool = {
        type: 'function',
        function: {
            name: 'browser_action',
            description: 'Fast browser/project-window operations for this same-origin toolkit workspace.',
            parameters: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: [
                            'list_windows',
                            'new_window',
                            'switch_window',
                            'focus_current',
                            'close_window',
                            'reload_window',
                            'back',
                            'forward',
                            'dispatch_ui_action',
                            'broadcast_ui_action',
                            'set_window_label'
                        ],
                        description: 'The browser/window operation to execute.'
                    },
                    target: {
                        type: 'string',
                        description: 'Window id/label/title/url fragment, or project section target.'
                    },
                    url: {
                        type: 'string',
                        description: 'URL or hash to open for new_window.'
                    },
                    label: {
                        type: 'string',
                        description: 'Human readable label for the current project window.'
                    },
                    ui_action: {
                        type: 'object',
                        description: 'ui_action argument object to dispatch to one or more project windows.'
                    },
                    reason: {
                        type: 'string',
                        description: 'Short natural-language reason shown in the tool status.'
                    }
                },
                required: ['action']
            }
        }
    };

    let pendingKnowledgeGraphContext = null;

    let mathJaxPromise = null;
    function hasMathSyntax(value) {
        const text = String(value || '');
        return text.includes('$$') ||
            text.includes('\\[') ||
            text.includes('\\(') ||
            /\$(?![\s$])(?:[^$]*\S)?\$/.test(text);
    }
    function ensureMathJax() {
        if (window.MathJax?.typesetPromise) return Promise.resolve(window.MathJax);
        if (window.__cipherToolMathJaxPromise) return window.__cipherToolMathJaxPromise;
        if (mathJaxPromise) return mathJaxPromise;
        window.MathJax = {
            tex: { inlineMath: [['$', '$'], ['\\(', '\\)']], displayMath: [['$$', '$$'], ['\\[', '\\]']] },
            svg: { fontCache: 'global' }
        };
        mathJaxPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js';
            s.async = true;
            s.onload = () => resolve(window.MathJax);
            s.onerror = reject;
            document.head.appendChild(s);
        });
        window.__cipherToolMathJaxPromise = mathJaxPromise;
        return mathJaxPromise;
    }
    let mjBusy = false, mjLast = 0;
    function renderMath(el, force = false) {
        if (!hasMathSyntax(el?.textContent)) return;
        if (!mjBusy && (force || Date.now() - mjLast > 250)) {
            mjBusy = true; mjLast = Date.now();
            ensureMathJax()
                .then(() => window.MathJax?.typesetPromise?.([el]))
                .catch(() => { })
                .finally(() => { mjBusy = false; });
        }
    }

    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inline = s => esc(s).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');

    function splitMarkdownTableRow(line) {
        const raw = String(line || '').trim().replace(/^\|/, '').replace(/\|$/, '');
        const cells = [];
        let cell = '';
        for (let i = 0; i < raw.length; i++) {
            const ch = raw[i];
            if (ch === '\\' && raw[i + 1] === '|') {
                cell += '|';
                i++;
                continue;
            }
            if (ch === '|') {
                cells.push(cell.trim());
                cell = '';
                continue;
            }
            cell += ch;
        }
        cells.push(cell.trim());
        return cells;
    }

    function isMarkdownTableDivider(line) {
        const cells = splitMarkdownTableRow(line);
        return cells.length >= 2 && cells.every(cell => /^:?-{3,}:?$/.test(cell.replace(/\s+/g, '')));
    }

    function isMarkdownTableAt(lines, index) {
        const header = String(lines[index] || '').trim();
        const divider = String(lines[index + 1] || '').trim();
        return header.includes('|') &&
            splitMarkdownTableRow(header).length >= 2 &&
            isMarkdownTableDivider(divider);
    }

    function tableAlignment(dividerCell) {
        const marker = String(dividerCell || '').replace(/\s+/g, '');
        if (marker.startsWith(':') && marker.endsWith(':')) return 'center';
        if (marker.endsWith(':')) return 'right';
        if (marker.startsWith(':')) return 'left';
        return '';
    }

    function tableCellAttrs(align) {
        return align ? ` style="text-align:${align}"` : '';
    }

    function consumeMarkdownTable(lines, startIndex) {
        const headers = splitMarkdownTableRow(lines[startIndex]);
        const alignments = splitMarkdownTableRow(lines[startIndex + 1]).map(tableAlignment);
        const rows = [];
        let index = startIndex + 2;

        while (index < lines.length) {
            const line = String(lines[index] || '').trim();
            if (!line || !line.includes('|') || line.startsWith('```')) break;
            const cells = splitMarkdownTableRow(line);
            if (cells.length < 2) break;
            rows.push(cells);
            index++;
        }

        const head = headers.map((cell, cellIndex) => {
            const align = tableCellAttrs(alignments[cellIndex] || '');
            return `<th${align}>${inline(cell)}</th>`;
        }).join('');
        const body = rows.map(row => {
            const cells = headers.map((_, cellIndex) => {
                const align = tableCellAttrs(alignments[cellIndex] || '');
                return `<td${align}>${inline(row[cellIndex] || '')}</td>`;
            }).join('');
            return `<tr>${cells}</tr>`;
        }).join('');

        return {
            html: `<div class="agent-table-wrap"><table class="agent-markdown-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`,
            nextIndex: index
        };
    }

    function fmt(text) {
        if (!text) return '';
        const lines = String(text).split('\n');
        let html = '', inCode = false, inMath = false, buf = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const t = line.trim();

            if (t.startsWith('```')) {
                if (inCode) { html += `<pre><code>${esc(buf.join('\n'))}</code></pre>`; buf = []; }
                inCode = !inCode;
                continue;
            }
            if (inCode) { buf.push(line); continue; }

            if (!inMath && (t.startsWith('\\[') || t.startsWith('$$'))) {
                inMath = true; buf.push(line);
                if ((t.endsWith('\\]') || t.endsWith('$$')) && t.length > 2) {
                    html += `<div class="math-block">${buf.join('\n')}</div>`; buf = []; inMath = false;
                }
                continue;
            }
            if (inMath) {
                buf.push(line);
                if (t.endsWith('\\]') || t.endsWith('$$')) {
                    html += `<div class="math-block">${buf.join('\n')}</div>`; buf = []; inMath = false;
                }
                continue;
            }

            if (isMarkdownTableAt(lines, i)) {
                const table = consumeMarkdownTable(lines, i);
                html += table.html;
                i = table.nextIndex - 1;
                continue;
            }

            if (!t) continue;
            if (t.startsWith('### ')) html += `<h3>${inline(t.slice(4))}</h3>`;
            else if (t.startsWith('## ')) html += `<h2>${inline(t.slice(3))}</h2>`;
            else if (t.startsWith('# ')) html += `<h1>${inline(t.slice(2))}</h1>`;
            else if (/^[-*] /.test(t)) html += `<ul><li>${inline(t.slice(2))}</li></ul>`;
            else html += `<p>${inline(line)}</p>`;
        }

        if (inCode) html += `<pre><code>${esc(buf.join('\n'))}</code></pre>`;
        if (inMath) html += `<div class="math-block">${buf.join('\n')}</div>`;
        return html.replace(/<\/ul><ul>/g, '');
    }

    textarea.addEventListener('input', function () {
        clearInlineSuggestions();
        this.style.height = '24px';
        this.style.height = Math.min(this.scrollHeight, 120) + 'px';
    });
    textarea.addEventListener('keydown', e => {
        if (voiceInput.active || voiceInput.starting) {
            e.preventDefault();
            return;
        }
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
    });
    setupSubmitVoiceButton();
    setupTextareaVoiceHold();

    collapseBtn.addEventListener('click', closeChatWindow);
    const openChatFromInput = () => {
        if (!isChatActive) {
            activateChat({ showSuggestions: showSuggestionsOnNextOpen && !isSending });
        }
    };
    textarea.addEventListener('focus', openChatFromInput);
    textarea.addEventListener('pointerdown', openChatFromInput);
    suggestions?.querySelectorAll('.agent-suggestion-btn').forEach(btn => {
        btn.addEventListener('click', () => submitSuggestionPrompt(String(btn.textContent || '').trim()));
    });
    hideExternalSuggestions();
    window.addEventListener('cipher-login-success', () => {
        history.querySelector('.agent-login-required')?.remove();
        textarea.focus();
    });
    // Always start as the floating orb on every viewport. The agent chat opens from the orb.
    dockAgent({ immediate: true, preserveChat: false });
    const handleAgentViewportChange = event => {
        if (event.matches && !isDocked && !isChatActive && messages.length <= 1) {
            dockAgent({ immediate: true, preserveChat: false });
            return;
        }
        if (isDocked) applyOrbPosition();
    };
    if (mobileAgentMedia.addEventListener) {
        mobileAgentMedia.addEventListener('change', handleAgentViewportChange);
    } else if (mobileAgentMedia.addListener) {
        mobileAgentMedia.addListener(handleAgentViewportChange);
    }

    let orbViewportResizeTimer = null;
    const handleAgentViewportResize = () => {
        if (!isDocked) return;
        clearTimeout(orbViewportResizeTimer);
        orbViewportResizeTimer = setTimeout(() => applyOrbPosition(), 80);
    };
    window.addEventListener('resize', handleAgentViewportResize);
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', handleAgentViewportResize);
    }

    const scrollDown = () => setTimeout(() => history.scrollTo({ top: history.scrollHeight, behavior: 'smooth' }), 10);

    function setAiMessageBody(msgEl, html) {
        const body = msgEl?.querySelector?.('.agent-ai-content');
        if (body) {
            body.innerHTML = html;
            renderMath(body, true);
            return;
        }
        if (!msgEl) return;
        msgEl.innerHTML = html;
        renderMath(msgEl, true);
    }

    function hideExternalSuggestions() {
        suggestions?.classList.add('hidden');
    }

    function clearInlineSuggestions() {
        if (inlineSuggestionsEl) inlineSuggestionsEl.remove();
        inlineSuggestionsEl = null;
    }

    function showInlineSuggestions() {
        clearInlineSuggestions();
        if (!suggestionPrompts.length || isSending) return;
        const wrap = document.createElement('div');
        wrap.className = 'agent-inline-suggestions';
        const title = document.createElement('div');
        title.className = 'agent-inline-suggestions-title';
        title.textContent = messages.length > 1 ? '继续试试' : '你可以这样问';
        wrap.appendChild(title);
        suggestionPrompts.forEach(prompt => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'agent-suggestion-btn';
            btn.textContent = prompt;
            btn.addEventListener('click', () => submitSuggestionPrompt(prompt));
            wrap.appendChild(btn);
        });
        inlineSuggestionsEl = wrap;
        history.appendChild(wrap);
        scrollDown();
    }

    function submitSuggestionPrompt(prompt) {
        clearInlineSuggestions();
        showSuggestionsOnNextOpen = false;
        textarea.value = prompt;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        send();
    }

    function activateChat(options = {}) {
        chatWindow.classList.add('active');
        isChatActive = true;
        hideExternalSuggestions();
        if (options.showSuggestions) showInlineSuggestions();
        else clearInlineSuggestions();
    }

    function deactivateChat(markNextOpen = true) {
        chatWindow.classList.remove('active');
        isChatActive = false;
        clearInlineSuggestions();
        if (markNextOpen) showSuggestionsOnNextOpen = true;
    }

    function addMsg(role, text) {
        const d = document.createElement('div');
        d.className = `agent-msg agent-msg-${role}`;
        role === 'user' ? (d.textContent = text) : (d.innerHTML = fmt(text));
        history.appendChild(d);
        if (activeLoadingEl && activeLoadingEl !== d && history.contains(activeLoadingEl)) {
            history.appendChild(activeLoadingEl);
        }
        scrollDown();
        return d;
    }

    function addToolMsg(text) {
        const raw = String(text == null ? '' : text);
        const d = document.createElement('details');
        d.className = 'agent-msg agent-msg-tool agent-tool-details';
        const summary = document.createElement('summary');
        summary.className = 'agent-tool-summary';
        const firstLine = raw.split('\n').find(line => line.trim()) || '工具结果';
        summary.textContent = '工具结果：' + (firstLine.length > 96 ? firstLine.slice(0, 96) + '…' : firstLine);
        const body = document.createElement('div');
        body.className = 'agent-tool-body';
        body.textContent = raw;
        d.appendChild(summary);
        d.appendChild(body);
        history.appendChild(d);
        if (activeLoadingEl && history.contains(activeLoadingEl)) {
            history.appendChild(activeLoadingEl);
        }
        scrollDown();
        return d;
    }

    function getAuthUser() {
        try {
            return window.CipherAuth?.getUser?.() || null;
        } catch (error) {
            return null;
        }
    }

    function showLoginRequired() {
        activateChat({ showSuggestions: false });
        let element = history.querySelector('.agent-login-required');
        if (!element) {
            element = addMsg('ai', '请先登录后再和 Agentmaster 对话。登录后，使用次数与聊天记录会绑定当前账号。');
            element.classList.add('agent-login-required');
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'cyber-button';
            button.innerHTML = '<span class="cyber-button__tag">登录 / 注册</span>';
            button.addEventListener('click', () => {
                window.CipherAuth?.openModal?.();
            });
            element.appendChild(button);
        } else {
            history.appendChild(element);
        }
        scrollDown();
    }

    function showLoading(label) {
        const d = document.createElement('div');
        d.className = 'agent-msg agent-msg-ai agent-loading';
        d.innerHTML = '<div class="agent-dot"></div><div class="agent-dot"></div><div class="agent-dot"></div>';
        const text = document.createElement('span');
        text.textContent = label || '正在运行…';
        d.appendChild(text);
        activeLoadingEl = d;
        history.appendChild(d);
        scrollDown();
        return d;
    }

    function setLoadingLabel(label) {
        if (!activeLoadingEl || !label) return;
        const text = activeLoadingEl.querySelector('span');
        if (!text) return;
        let nextText = label;
        if (label === '正在生成…' && activeProgressStart > 0) {
            const seconds = Math.max(0, Math.floor((Date.now() - activeProgressStart) / 1000));
            nextText = seconds > 0 ? `正在生成… ${seconds}s` : '正在生成…';
        }
        if (text.textContent !== nextText) text.textContent = nextText;
    }

    function setupSubmitVoiceButton() {
        submitBtn.title = '点击收起为悬浮球';
        submitBtn.setAttribute('aria-label', '收纳助手');
        submitBtn.addEventListener('click', () => dockAgent());
    }

    function setupTextareaVoiceHold() {
        textarea.title = '长按输入框语音输入';
        textarea.setAttribute('aria-label', '长按输入框语音输入');
        const releasePointer = pointerId => {
            try {
                textarea.releasePointerCapture?.(pointerId);
            } catch (error) {
                // Ignore pointer capture release failures.
            }
        };
        const clearHold = () => {
            if (voiceInput.pressTimer) {
                clearTimeout(voiceInput.pressTimer);
                voiceInput.pressTimer = null;
            }
            if (voiceInput.pointerId !== null) {
                releasePointer(voiceInput.pointerId);
                voiceInput.pointerId = null;
            }
        };

        textarea.addEventListener('pointerdown', event => {
            if (event.button !== undefined && event.button !== 0) return;
            if (voiceInput.active || voiceInput.starting || voiceInput.stopping) return;
            // 输入框已有文字时不激活语音，保留正常的光标定位、选词和右键行为。
            if (textarea.value.trim()) return;
            clearHold();
            voiceInput.pointerId = event.pointerId;
            voiceInput.holdStartX = event.clientX;
            voiceInput.holdStartY = event.clientY;
            voiceInput.releaseRequested = false;
            voiceInput.pendingAction = null;
            try {
                textarea.setPointerCapture?.(event.pointerId);
            } catch (error) {
                // Synthetic/expired pointer ids cannot be captured; recording still works.
            }
            voiceInput.pressTimer = setTimeout(() => {
                voiceInput.pressTimer = null;
                if (textarea.value.trim()) return;
                beginVoiceInput();
            }, VOICE_LONG_PRESS_MS);
        });

        // 上滑是语音手势，不取消长按；横向拖动（选词）或明显下滑才放弃。
        textarea.addEventListener('pointermove', event => {
            if (!voiceInput.pressTimer) return;
            const dx = event.clientX - voiceInput.holdStartX;
            const dy = event.clientY - voiceInput.holdStartY;
            if (dy > 28 || (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy))) clearHold();
        });

        textarea.addEventListener('pointerup', event => {
            if (voiceInput.hud) return;
            clearHold();
            releasePointer(event.pointerId);
            if (voiceInput.starting) {
                voiceInput.releaseRequested = true;
                return;
            }
            if (voiceInput.active) stopVoiceInput(true);
        });

        textarea.addEventListener('pointercancel', event => {
            if (voiceInput.hud) return;
            clearHold();
            releasePointer(event.pointerId);
            if (voiceInput.active || voiceInput.starting) cancelVoiceInput();
        });

        textarea.addEventListener('contextmenu', event => {
            if (voiceInput.pressTimer || voiceInput.active || voiceInput.starting || voiceInput.hud) {
                event.preventDefault();
            }
        });

        // 长按/录音期间禁止页面跟着手指滚动，否则浏览器会抛 pointercancel，
        // 表现为“上滑一点就取消录音并弹出键盘”。
        window.addEventListener('touchmove', event => {
            if (!(voiceInput.pressTimer || voiceInput.active || voiceInput.starting || voiceInput.hud)) return;
            if (event.cancelable) event.preventDefault();
        }, { passive: false, capture: true });
    }

    function closeVoiceHud() {
        if (!voiceInput.hud) return;
        voiceInput.hud.close();
        voiceInput.hud = null;
    }

    function handleVoiceAction(action) {
        if (action === 'cancel') {
            if (voiceInput.starting) {
                voiceInput.pendingAction = 'cancel';
                return;
            }
            if (voiceInput.active || voiceInput.client) cancelVoiceInput();
            return;
        }
        if (voiceInput.starting) {
            voiceInput.pendingAction = action === 'edit' ? 'edit' : 'send';
            return;
        }
        if (voiceInput.active && !voiceInput.stopping) stopVoiceInput(action !== 'edit');
    }

    function createVoiceHud() {
        if (!window.PzMVoiceGesture) return null;
        return new window.PzMVoiceGesture({
            defaultAction: 'send',
            defaultHint: '松手发送',
            onAction: handleVoiceAction,
            onCancel: () => {
                if (voiceInput.starting) {
                    voiceInput.pendingAction = 'cancel';
                    return;
                }
                if (voiceInput.active || voiceInput.client) cancelVoiceInput();
            }
        });
    }

    async function beginVoiceInput() {
        if (textarea.value.trim()) return false;
        const VoiceInput = window.PzMVoiceInput;
        if (!VoiceInput) {
            resetVoiceInputUi();
            addToolMsg('语音输入组件未加载，请刷新页面重试。');
            return false;
        }
        const client = new VoiceInput();
        voiceInput.client = client;
        voiceInput.active = false;
        voiceInput.starting = true;
        voiceInput.stopping = false;
        voiceInput.sendOnEnd = true;
        voiceInput.pendingAction = null;
        voiceInput.initialText = textarea.value.trim();
        voiceInput.transcript = '';
        clearTimeout(voiceInput.maxTimer);
        voiceInput.maxTimer = null;
        voiceInput.hud = createVoiceHud();
        const hasVoiceHud = Boolean(voiceInput.hud);
        voiceInput.hud?.prepare({
            pointerId: voiceInput.pointerId,
            clientX: voiceInput.holdStartX,
            clientY: voiceInput.holdStartY
        });
        textarea.readOnly = true;
        textarea.blur();
        textarea.placeholder = hasVoiceHud ? '' : '正在请求麦克风权限…';
        const statusMessage = voiceInput.hud ? null : addToolMsg('正在请求麦克风权限…');
        try {
            await client.start();
            if (voiceInput.client !== client) return false;
            voiceInput.active = true;
            voiceInput.starting = false;
            textarea.placeholder = hasVoiceHud ? '' : '正在录音，松开结束并转文字';
            if (statusMessage) statusMessage.textContent = '正在录音。松开输入框结束并转为文字。';
            voiceInput.hud?.begin(client.stream);
            if (voiceInput.pendingAction) {
                const action = voiceInput.pendingAction;
                voiceInput.pendingAction = null;
                if (action === 'cancel') {
                    cancelVoiceInput();
                } else {
                    stopVoiceInput(action !== 'edit');
                }
                return true;
            }
            if (voiceInput.releaseRequested) {
                voiceInput.releaseRequested = false;
                stopVoiceInput(true);
                return true;
            }
            voiceInput.maxTimer = setTimeout(() => stopVoiceInput(true), 115000);
            return true;
        } catch (error) {
            statusMessage?.remove();
            closeVoiceHud();
            resetVoiceInputUi();
            addToolMsg(`录音启动失败：${error.message}`);
            return false;
        }
    }

    async function stopVoiceInput(sendOnEnd) {
        if (!voiceInput.client) {
            resetVoiceInputUi();
            return;
        }
        if (voiceInput.starting) {
            voiceInput.releaseRequested = true;
            return;
        }
        if (voiceInput.stopping) return;
        voiceInput.sendOnEnd = Boolean(sendOnEnd);
        voiceInput.stopping = true;
        voiceInput.hud?.transcribing();
        const hasVoiceHud = Boolean(voiceInput.hud);
        clearTimeout(voiceInput.maxTimer);
        voiceInput.maxTimer = null;
        textarea.placeholder = hasVoiceHud ? '' : '正在识别…';
        try {
            const result = await voiceInput.client.stop();
            voiceInput.transcript = normalizeVoiceTranscript(result.text);
            finishVoiceInput();
        } catch (error) {
            resetVoiceInputUi();
            addToolMsg(`语音识别失败：${error.message}`);
        }
    }

    function cancelVoiceInput() {
        closeVoiceHud();
        resetVoiceInputUi({ focus: false });
        addToolMsg('已取消语音输入。');
    }

    function finishVoiceInput() {
        const shouldSend = voiceInput.sendOnEnd;
        const transcript = normalizeVoiceTranscript(voiceInput.transcript);
        resetVoiceInputUi();
        if (!transcript) {
            addToolMsg('没有识别到语音内容。');
            return;
        }
        updateVoiceTextarea(transcript);
        if (!getAuthUser()) {
            addToolMsg('语音已转为文字。登录后才能发送给 Agentmaster。');
            textarea.focus();
            return;
        }
        if (shouldSend) send();
        else textarea.focus();
    }

    function resetVoiceInputUi(options) {
        const focus = !options || options.focus !== false;
        closeVoiceHud();
        clearTimeout(voiceInput.maxTimer);
        voiceInput.maxTimer = null;
        textarea.readOnly = false;
        textarea.placeholder = '请输入你的问题…长按语音';
        if (focus) textarea.focus();
        else textarea.blur();
        if (voiceInput.client) {
            try {
                voiceInput.client.cancel();
            } catch (error) {
                // Ignore recorder shutdown errors.
            }
        }
        voiceInput.client = null;
        voiceInput.active = false;
        voiceInput.starting = false;
        voiceInput.stopping = false;
        voiceInput.sendOnEnd = false;
        voiceInput.releaseRequested = false;
        voiceInput.pendingAction = null;
    }

    function updateVoiceTextarea(transcript) {
        const initial = voiceInput.initialText;
        const text = initial && transcript ? `${initial} ${transcript}` : (transcript || initial);
        textarea.value = text;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function normalizeVoiceTranscript(value) {
        return String(value || '').replace(/\s+/g, ' ').trim();
    }

    async function send() {
        if (isSending) {
            addToolMsg('Agentmaster 正在处理上一条请求，请稍候...');
            return;
        }
        const text = textarea.value.trim();
        if (!text) return;
        if (!getAuthUser()) {
            showLoginRequired();
            return;
        }
        isSending = true;
        let loader = null;
        try {
            await runSend(text, function (element) { loader = element; });
        } finally {
            if (loader) {
                loader.remove();
                if (activeLoadingEl === loader) activeLoadingEl = null;
            }
            isSending = false;
            currentUsageTurnId = '';
            if (isChatActive && !textarea.value.trim()) {
                showSuggestionsOnNextOpen = true;
                showInlineSuggestions();
            }
        }
    }

    async function runSend(text, setLoader) {
        textarea.value = '';
        textarea.style.height = '24px';

        if (!isChatActive) activateChat({ showSuggestions: false });
        clearInlineSuggestions();
        showSuggestionsOnNextOpen = false;

        addMsg('user', text);
        messages.push({ role: 'user', content: text });
        window.__agentmasterTurnBuildState = { success: false };
        window.__agentmasterTurnAdjustState = { count: 0 };
        if (isIndustrialModelingRequest(text)) {
            industrialIntentContextUntil = Date.now() + INDUSTRIAL_INTENT_CONTEXT_MS;
        }
        if (isWorldModelingRequest(text)) {
            worldIntentContextUntil = Date.now() + WORLD_INTENT_CONTEXT_MS;
        }

        const fastResult = await tryRunFastCommand(text);
        if (fastResult) {
            if (fastResult.tool) addToolMsg(fastResult.tool);
            if (fastResult.reply) addMsg('ai', fastResult.reply);
            rememberAssistant(fastResult.reply || fastResult.tool || 'Fast action completed.');
            return;
        }

        const allowKnowledgeGraphRetrieval = shouldAllowKnowledgeGraphRetrieval(text);
        if (allowKnowledgeGraphRetrieval) {
            const handled = await runKnowledgeGraphRag(text, { requireEvidence: true });
            if (handled) return;
            addMsg('ai', '本地世界知识语料中没有检索到与该节点相关的原文段落。请先在知识图谱中重新编译世界知识数据，或换一个更具体的问法。');
            rememberAssistant('本地世界知识语料中没有检索到与该节点相关的原文段落，本轮没有回答。');
            return;
        }

        const allowAgentTools = true;
        const MAX_TOOL_STEPS = 10;
        const maxHarnessSteps = allowAgentTools ? MAX_TOOL_STEPS + 1 : 1;
        const workingMessages = buildRequestMessages(buildConversationMessages(), allowAgentTools);
        if (allowAgentTools && isCircuitRelatedRequest(text)) {
            const initialCircuitShot = await captureCircuitScreenshot();
            if (initialCircuitShot) {
                for (let i = workingMessages.length - 1; i >= 0; i -= 1) {
                    if (workingMessages[i] && workingMessages[i].role === 'user') {
                        workingMessages[i] = Object.assign({}, workingMessages[i], {
                            content: withCircuitScreenshotContent(workingMessages[i].content, initialCircuitShot)
                        });
                        break;
                    }
                }
            }
        }
        let finalReply = '';
        let repairPending = false;

        currentUsageTurnId = `agentmaster-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        activeProgressStart = Date.now();
        setLoader(showLoading('正在生成…'));
        setLoadingLabel('正在生成…');
        const progressTimer = setInterval(() => {
            if (!activeLoadingEl) return;
            const labelEl = activeLoadingEl.querySelector('span');
            if (!labelEl) return;
            if (!/^正在生成/.test(labelEl.textContent || '')) return;
            setLoadingLabel('正在生成…');
        }, 1000);
        let discoveryStreak = 0;

        const clipHarnessResult = (value, maxChars = 8000) => {
            const text = String(value || '');
            return text.length > maxChars ? `${text.slice(0, maxChars)}\n…[工具结果已截断]` : text;
        };
        const describeToolCall = (call) => {
            try {
                const args = JSON.parse(call.arguments || '{}');
                return args.action ? `${call.name}:${args.action}` : call.name;
            } catch (error) {
                return call.name || 'tool';
            }
        };
        const describeInlineAction = (action) => {
            return action?.arguments?.action || action?.name || 'tool';
        };
        const serializeActionArguments = (toolCalls, inlineActions) => {
            const parts = [];
            toolCalls.forEach(call => parts.push(`${call.name}(${clipHarnessResult(call.arguments, 3000)})`));
            inlineActions.forEach(action => parts.push(`${action.name} ${clipHarnessResult(JSON.stringify(action.arguments || {}), 3000)}`));
            return parts.join('\n');
        };

        try {
            for (let step = 0; step < maxHarnessSteps; step += 1) {
                const canUseTools = allowAgentTools && step < MAX_TOOL_STEPS;
                let requestMessages = workingMessages;
                if (!canUseTools && allowAgentTools) {
                    requestMessages = buildRequestMessages(workingMessages, false);
                    requestMessages.push({
                        role: 'user',
                        content: [
                            '[AGENT HARNESS — FINAL STEP]',
                            'Tools are no longer available in this step. Summarize in Chinese only if the task is actually complete.',
                            'If validation still reports errors, state the exact remaining issue and what was produced so far; never claim success.',
                            'Do not repeat full code or raw tool output.'
                        ].join('\n')
                    });
                }

                setLoadingLabel(step === 0 ? '正在生成…' : (canUseTools ? '正在处理结果…' : '正在整理回答…'));
                const tools = [];
                if (AGENT_USE_NATIVE_TOOLS && canUseTools) tools.push(uiActionTool, browserActionTool);
                const payload = {
                    messages: requestMessages,
                    stream: true
                };
                Object.assign(payload, getAgentReasoningPayload());
                if (AGENT_MODEL) payload.model = AGENT_MODEL;
                if (tools.length) payload.tools = tools;

                const requestTimeoutMs = getAgentRequestTimeoutMs();
                const requestController = new AbortController();
                const requestTimer = requestTimeoutMs > 0
                    ? setTimeout(() => requestController.abort(), requestTimeoutMs)
                    : null;
                let res;
                try {
                    res = await fetch(AGENT_API_URL, {
                        method: 'POST',
                        headers: buildUsageHeaders(),
                        body: JSON.stringify(payload),
                        signal: requestController.signal
                    });
                } catch (fetchError) {
                    if (requestTimer) clearTimeout(requestTimer);
                    if (requestController.signal.aborted) {
                        addMsg('ai', `**[Timeout]** 模型请求超时（${Math.round(requestTimeoutMs / 1000)} 秒），请稍后重试。`);
                        rememberAssistant(`上一轮模型请求超时（${Math.round(requestTimeoutMs / 1000)} 秒）。`);
                        return;
                    }
                    throw fetchError;
                }

                if (requestTimer) clearTimeout(requestTimer);
                if (!res.ok) {
                    const errorText = await res.text().catch(() => '');
                    const detail = errorText ? `\n\n${errorText.slice(0, 500)}` : '';
                    addMsg('ai', `**[Error]** API request failed: ${res.status}${detail}`);
                    rememberAssistant(`上一轮请求失败（HTTP ${res.status}），没有拿到回答。${errorText ? `上游返回：${errorText.slice(0, 300)}` : ''}`);
                    return;
                }

                const streamResult = await readStream(res, canUseTools);
                const { reply, reasoning, toolCalls, inlineActions, msgEl } = streamResult;
                const activeToolCalls = canUseTools ? toolCalls : [];
                const activeInlineActions = canUseTools ? inlineActions : [];
                const hasActions = activeToolCalls.length > 0 || activeInlineActions.length > 0;

                if (!hasActions) {
                    if (repairPending && canUseTools && step < maxHarnessSteps - 1) {
                        setAiMessageBody(msgEl, '<p>校验未通过，正在继续修复...</p>');
                        addToolMsg('Harness 校验未通过：要求模型继续调用工具修复，本轮文字答复不作为最终结果。');
                        workingMessages.push({
                            role: 'assistant',
                            content: reply || '[AGENT HARNESS] 模型没有调用修复工具。'
                        });
                        workingMessages.push({
                            role: 'user',
                            content: '[AGENT HARNESS — REPAIR REQUIRED] 上一轮工具结果未通过校验。继续调用工具修正并实际完成电路，不要只给解释、失败总结或最终答复；除非全部步骤耗尽。'
                        });
                        continue;
                    }
                    finalReply = String(reply || '').trim();
                    if (!finalReply) {
                        finalReply = emptyReplyNote(reasoning);
                        setAiMessageBody(msgEl, fmt(finalReply));
                    }
                    rememberAssistant(finalReply);
                    break;
                }

                setLoadingLabel('正在执行操作…');
                lastOperationContextUntil = Date.now() + OPERATION_CONTEXT_MS;
                const nativeResults = await executeToolCalls(activeToolCalls);
                const inlineResults = await executeInlineActions(activeInlineActions);
                const resultObjects = [...nativeResults, ...inlineResults].filter(Boolean);
                const executed = resultObjects
                    .map(result => typeof result === 'string' ? result : (result.message || JSON.stringify(result)))
                    .filter(Boolean);
                const mustRepair = resultObjects.some(result => result
                    && typeof result === 'object'
                    && (result.success === false || result.mustRepair === true));
                repairPending = mustRepair;

                const actionLabels = [
                    ...activeToolCalls.map(describeToolCall),
                    ...activeInlineActions.map(describeInlineAction)
                ];
                const actionText = actionLabels.join('、') || '工具调用';
                const argumentText = serializeActionArguments(activeToolCalls, activeInlineActions);

                const firstLines = executed
                    .map(text => String(text).split('\n').find(line => line.trim()))
                    .filter(Boolean);
                if (!reply && msgEl) {
                    const firstLine = (firstLines[0] || 'Action completed.');
                    const label = firstLine.length > 240 ? firstLine.slice(0, 240) + '…' : firstLine;
                    setAiMessageBody(msgEl, fmt(label) + '<p>详细结果见上方工具消息。</p>');
                }
                const executedActionNames = [
                    ...activeToolCalls.map(call => { try { return normalizeUiActionName(JSON.parse(call.arguments || '{}').action || ''); } catch { return ''; } }),
                    ...activeInlineActions.map(action => normalizeUiActionName(action.arguments?.action || action.name || ''))
                ].filter(Boolean);
                const discoveryActions = new Set(['list_circuit_templates', 'read_circuit_template', 'circuit_components', 'read_circuit', 'read_pcb_code', 'read_industrial_code', 'industrial_status', 'industrial_reference', 'read_world_code', 'world_status', 'world_reference']);
                const onlyDiscovery = executedActionNames.length > 0 && executedActionNames.every(name => discoveryActions.has(name));
                discoveryStreak = onlyDiscovery ? discoveryStreak + 1 : 0;

                const circuitActionExecuted = executedActionNames.some(name => name === 'build_circuit' || name === 'adjust_circuit_layout');
                const circuitShot = circuitActionExecuted ? await captureCircuitScreenshot() : '';
                workingMessages.push({
                    role: 'assistant',
                    content: reply || `[AGENT HARNESS] 已调用工具：${actionText}\n${argumentText}`
                });
                const harnessText = [
                    mustRepair ? '[AGENT HARNESS — REPAIR REQUIRED]' : '[AGENT HARNESS — TOOL RESULTS]',
                    `已执行：${actionText}`,
                    '工具结果：',
                    clipHarnessResult(executed.join('\n\n---\n\n') || '没有返回工具结果。'),
                    '',
                    mustRepair
                        ? '校验器判定本轮结果仍不合格。必须继续调用工具修正；不要给用户最终完成答复。'
                        : '请检查结果是否真正完成了用户目标。',
                    circuitShot ? '当前电路画布的渲染截图已附在本条消息中。请直接观察截图里的布局：是否还有明显的大块留白、元件拥挤、对齐不齐或走线凌乱；如有且尚未调整，可调用 adjust_circuit_layout 一次；否则直接简短回答用户。' : '',
                    '如果 success=false、errors 非空、issues 非空、数值或参数不支持、建模层级或尺寸明显不对，必须继续调用工具修正；不要声称成功。',
                    '如果结果成功且满足目标，直接用中文给用户一个简短最终答复，不要重复完整代码。',
                    '如果刚完成的是模板/元件查询或只搭建了中间步骤，且还没有完成用户要求，下一步必须继续调用工具完成设计，不要停在这里。'
                ].filter(Boolean).join('\n');
                workingMessages.push({
                    role: 'user',
                    content: withCircuitScreenshotContent(harnessText, circuitShot)
                });

                if (step === MAX_TOOL_STEPS - 1) {
                    setLoadingLabel('正在整理最终回答…');
                }
            }

            if (!finalReply) {
                const fallback = '工具已执行，但模型没有在自动复查阶段返回最终说明。请查看上方工具结果；如果仍不符合预期，回复 继续 让我重新检查。';
                addMsg('ai', fallback);
                rememberAssistant(fallback);
            }
        } catch (err) {
            const timeout = err?.name === 'AbortError' || /abort|超时|timeout/i.test(String(err?.message || ''));
            addMsg('ai', timeout ? '**[Timeout]** 模型请求超时或中断，请稍后重试。' : `**[Network Error]** ${err.message}`);
            rememberAssistant(timeout ? '上一轮请求超时或被中断。' : `上一轮请求网络异常：${err.message}`);
        } finally {
            clearInterval(progressTimer);
            activeProgressStart = 0;
        }
    }

    async function runKnowledgeGraphRag(userText, { requireEvidence = false } = {}) {
        const loader = showLoading('正在检索知识库…');
        try {
            const result = await Promise.race([
                executeKnowledgeGraphRetrieve({ query: userText, topK: 8 }),
                new Promise((_, reject) => setTimeout(() => reject(new Error('知识库检索超时')), 12000))
            ]);
            loader.remove();
            if (!result.localCount) return false;
            if (!requireEvidence && !result.seeds.length && result.coverage < 0.55) return false;
            await answerWithKnowledgeGraphRetrieval(userText, [result.message]);
            return true;
        } catch (err) {
            loader.remove();
            if (requireEvidence) {
                addMsg('ai', `**[Knowledge Graph Retrieval Error]** ${err.message}`);
                rememberAssistant(`上一轮知识图谱检索失败：${err.message}`);
                return true;
            }
            return false;
        }
    }

    function rememberAssistant(content) {
        const text = String(content || '').trim();
        if (!text) return;
        messages.push({ role: 'assistant', content: text });
    }

    function messageChars(message) {
        const content = message?.content;
        if (typeof content === 'string') return content.length;
        if (Array.isArray(content)) return content.reduce((sum, part) => sum + String(part?.text || '').length, 0);
        return 0;
    }

    function buildConversationMessages() {
        const system = messages.filter(message => message.role === 'system').slice(0, 1);
        const turns = messages.filter(message => message.role !== 'system');
        let used = system.reduce((sum, message) => sum + messageChars(message), 0);
        const kept = [];
        for (let i = turns.length - 1; i >= 0; i -= 1) {
            const message = turns[i];
            const size = messageChars(message);
            if (kept.length >= HISTORY_MIN_RECENT && used + size > HISTORY_CHAR_BUDGET) break;
            used += size;
            kept.unshift(message);
        }
        const folded = turns.length - kept.length;
        if (!folded) return [...system, ...kept];
        return [
            ...system,
            {
                role: 'system',
                content: `Earlier ${folded} messages were folded out to fit the context window. Continue the conversation from the retained turns and do not invent the folded content.`
            },
            ...kept
        ];
    }

    function emptyReplyNote(reasoning) {
        if (String(reasoning || '').trim()) {
            return '模型本轮只在推理阶段输出了内容，没有给出最终回答。回复「继续」我会沿同一思路接着写；也可以把要求拆小一点再发一次。';
        }
        return '模型本轮没有返回任何内容。请再发一次，或稍后在大模型 Agent 模块里确认模型与接口是否可用。';
    }

    function isConversationFollowup(text) {
        const raw = String(text || '').trim();
        if (!raw) return false;
        if (/^(?:(?:选项|option|number|no\.?|选|要|做|用)\s*)?(?:第\s*)?(?:[0-9]{1,2}|[一二三四五六七八九十]{1,2}|[A-Da-d])\s*(?:个|条|项|步|节|页)?$/i.test(raw)) return true;
        return /^(?:继续|接着|接着写|继续写|继续往下|往下|下一步|好|好的|可以|行|开始|就这样|go\s*on|continue|next)\s*[!！。,.，；;~～]*$/i.test(raw);
    }

    function isCircuitRelatedRequest(text) {
        return /电路|电路模拟|布局|排版|元件|重排|调整|继续|复杂|简单|仿真|搭建|搭|画|LED|电阻|电容|电感|二极管|三极管|运放|555|芯片|电源|滤波|振荡|放大|整流|电路图|波形/i.test(String(text || ''));
    }

    function withCircuitScreenshotContent(content, dataUrl) {
        if (!dataUrl || !/^data:image\//.test(dataUrl)) return content;
        var imagePart = { type: 'image_url', image_url: { url: dataUrl, detail: 'low' } };
        if (Array.isArray(content)) {
            return content.concat([imagePart]);
        }
        return [{ type: 'text', text: String(content == null ? '' : content) }, imagePart];
    }

    async function captureCircuitScreenshot() {
        try {
            var capture = window.electronicLabCaptureCircuitImage;
            if (!capture) capture = await waitForWindowFunction('electronicLabCaptureCircuitImage', 2500);
            if (!capture) return '';
            return capture({ maxSide: 640, quality: 0.82 }) || '';
        } catch (error) {
            return '';
        }
    }

    function buildRequestMessages(baseMessages, allowTools, allowKnowledgeGraphRetrieval = false) {
        if (allowKnowledgeGraphRetrieval) {
            const selected = pendingKnowledgeGraphContext || {};
            const guard = {
                role: 'system',
                content: [
                    'The latest user message asks about a selected knowledge-graph node.',
                    'Do not answer from memory first. Call the knowledge_graph_retrieve tool to retrieve the node knowledge base, then answer in Chinese.',
                    'Do not call ui_action or browser_action for this explanation request.',
                    `Selected node: ${selected.nodeName || 'unknown'}`,
                    `Graph path: ${selected.graphPath || 'unknown'}`
                ].join('\n')
            };
            return [baseMessages[0], guard, ...baseMessages.slice(1)];
        }
        if (allowTools) return baseMessages;
        const guard = {
            role: 'system',
            content: [
                'The latest user message is a normal information/explanation request, not a page-control request. Do not call tools and do not emit <ui_action> or <browser_action> blocks. Answer in the user language.',
                'Treat it as the next turn of this conversation: when it is a number, a letter, or a short reply such as 继续/好的/第2个, resolve it against your previous answer and continue from there instead of asking the user to repeat the request.'
            ].join('\n')
        };
        return [baseMessages[0], guard, ...baseMessages.slice(1)];
    }

    function getAgentReasoningPayload() {
        let mode = 'max';
        try {
            mode = String(localStorage.getItem('AGENTMASTER_REASONING_EFFORT') || window.AGENTMASTER_REASONING_EFFORT || 'max').trim().toLowerCase();
        } catch (error) {
            mode = 'max';
        }
        if (mode === 'off' || mode === 'none' || mode === 'disabled') {
            return { thinking: { type: 'disabled' }, reasoning_effort: 'none' };
        }
        if (mode === 'low' || mode === 'high' || mode === 'max') {
            return { thinking: { type: 'enabled' }, reasoning_effort: mode };
        }
        return { thinking: { type: 'enabled' }, reasoning_effort: 'max' };
    }

    function getAgentRequestTimeoutMs() {
        const custom = Number(window.AGENTMASTER_REQUEST_TIMEOUT_MS);
        return Number.isFinite(custom) && custom >= 1000 ? custom : 0;
    }

    function getAgentIdleTimeoutMs() {
        const custom = Number(window.AGENTMASTER_IDLE_TIMEOUT_MS);
        if (Number.isFinite(custom) && custom >= 1000) return custom;
        return getAgentRequestTimeoutMs();
    }

    async function readStream(res, allowInlineActions = true) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let reply = '', buf = '', reasoning = '';
        const toolCalls = [];
        const msgDiv = addMsg('ai', '');
        msgDiv.innerHTML = '';
        const contentEl = document.createElement('div');
        contentEl.className = 'agent-ai-content';
        msgDiv.appendChild(contentEl);
        let thinkingEl = null;
        let thinkingPreview = null;
        let thinkingBody = null;

        const ensureThinking = () => {
            if (thinkingEl) return;
            thinkingEl = document.createElement('details');
            thinkingEl.className = 'agent-thinking';
            thinkingEl.dataset.streaming = 'true';
            thinkingEl.innerHTML = [
                '<summary class="agent-thinking-head">',
                '<span class="agent-thinking-arrow" aria-hidden="true">▸</span>',
                '<span class="agent-thinking-label">思考</span>',
                '<span class="agent-thinking-preview"></span>',
                '</summary>',
                '<div class="agent-thinking-body"></div>'
            ].join('');
            msgDiv.insertBefore(thinkingEl, contentEl);
            thinkingPreview = thinkingEl.querySelector('.agent-thinking-preview');
            thinkingBody = thinkingEl.querySelector('.agent-thinking-body');
        };

        const updateThinking = (done = false) => {
            if (!String(reasoning || '').trim()) return;
            ensureThinking();
            const preview = reasoning.length > 220 ? `…${reasoning.slice(-220)}` : reasoning;
            thinkingPreview.textContent = preview.replace(/\s+/g, ' ').trim();
            thinkingBody.textContent = reasoning;
            if (done) {
                thinkingEl.dataset.streaming = 'false';
            }
        };

        const idleTimeoutMs = getAgentIdleTimeoutMs();
        while (true) {
            let readTimer = null;
            let chunk;
            try {
                if (idleTimeoutMs > 0) {
                    chunk = await Promise.race([
                        reader.read(),
                        new Promise((_, reject) => {
                            readTimer = setTimeout(() => reject(new Error('模型响应超时（长时间无数据）')), idleTimeoutMs);
                        })
                    ]);
                } else {
                    chunk = await reader.read();
                }
            } catch (readError) {
                try { await reader.cancel(); } catch (error) { /* ignore */ }
                throw readError;
            } finally {
                if (readTimer) clearTimeout(readTimer);
            }
            const { done, value } = chunk;
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split('\n');
            buf = lines.pop();

            for (const line of lines) {
                const t = line.trim();
                if (!t.startsWith('data: ') || t === 'data: [DONE]') continue;

                try {
                    const data = JSON.parse(t.slice(6));
                    if (data.error) {
                        reply += `\n**[Error]** ${data.error}`;
                    }

                    const choice = data.choices?.[0];
                    const delta = choice?.delta;
                    if (!delta) continue;

                    if (delta.reasoning_content) {
                        reasoning += delta.reasoning_content;
                        updateThinking(false);
                        if (!reply) setLoadingLabel('正在生成…');
                    }

                    if (delta.content) {
                        if (!reply) setLoadingLabel('正在生成…');
                        reply += delta.content;
                        contentEl.innerHTML = fmt(stripDsmlForDisplay(reply)) + '<span class="agent-caret"></span>';
                        renderMath(contentEl);
                        history.scrollTop = history.scrollHeight;
                    }

                    if (delta.tool_calls) {
                        mergeToolCalls(toolCalls, delta.tool_calls);
                    }
                } catch {
                    // Ignore malformed SSE fragments from compatible providers.
                }
            }
        }

        const extracted = extractInlineActions(reply);
        const parsed = allowInlineActions ? extracted : { text: extracted.text, actions: [] };
        const bodyHtml = parsed.text ? fmt(parsed.text) : `<p>${allowInlineActions ? '正在操作页面...' : esc(emptyReplyNote(reasoning))}</p>`;
        contentEl.innerHTML = bodyHtml;
        renderMath(contentEl, true);
        updateThinking(true);
        return {
            reply: parsed.text,
            reasoning,
            toolCalls: compactToolCalls(toolCalls),
            inlineActions: parsed.actions,
            msgEl: msgDiv,
            contentEl
        };
    }

    function mergeToolCalls(store, partials) {
        for (const partial of partials) {
            const index = partial.index ?? store.length;
            if (!store[index]) {
                store[index] = { id: '', type: 'function', function: { name: '', arguments: '' } };
            }
            if (partial.id) store[index].id = partial.id;
            if (partial.type) store[index].type = partial.type;
            if (partial.function?.name) store[index].function.name += partial.function.name;
            if (partial.function?.arguments) store[index].function.arguments += partial.function.arguments;
        }
    }

    function compactToolCalls(toolCalls) {
        return toolCalls
            .filter(Boolean)
            .filter(call => call.function?.name)
            .map(call => ({
                name: call.function.name,
                arguments: call.function.arguments || '{}'
            }));
    }

    async function executeToolCalls(toolCalls) {
        const results = [];
        for (const call of toolCalls) {
            try {
                const args = parseActionJson(call.arguments || '{}') || {};
                const result = await executeAgentAction(call.name, args);
                results.push(result);
                addToolMsg(result.message);
            } catch (err) {
                const message = `${call.name || 'tool'} failed: ${err.message}`;
                results.push({ success: false, message });
                addToolMsg(message);
            }
        }
        return results;
    }

    async function executeInlineActions(actions) {
        const results = [];
        for (const action of actions) {
            try {
                const result = await executeAgentAction(action.name, action.arguments);
                results.push(result);
                addToolMsg(result.message);
            } catch (err) {
                const message = `${action.name || 'inline action'} failed: ${err.message}`;
                results.push({ success: false, message });
                addToolMsg(message);
            }
        }
        return results;
    }

    function normalizeDsmlMarkup(text) {
        return String(text || '')
            .replace(/｜/g, '|')
            .replace(/<\s*\/\s*(?:\|\s*){0,2}\s*DSML\s*(?:\|\s*){0,2}/gi, '</||DSML||')
            .replace(/<\s*(?:\|\s*){0,2}\s*DSML\s*(?:\|\s*){0,2}/gi, '<||DSML||');
    }

    function parseDsmlParameter(raw, isString) {
        const value = String(raw || '').trim();
        if (isString) return value;
        try { return JSON.parse(value); } catch (error) { return value; }
    }

    function parseActionJson(raw) {
        let text = String(raw || '').trim()
            .replace(/^```(?:json|xml|html)?\s*/i, '')
            .replace(/```\s*$/i, '')
            .trim();
        if (!text) return null;
        try { return JSON.parse(text); } catch (error) { /* attempt repair below */ }
        let repaired = '';
        let inString = false;
        let escaped = false;
        for (const ch of text) {
            if (escaped) {
                repaired += ch;
                escaped = false;
            } else if (ch === '\\') {
                repaired += ch;
                escaped = true;
            } else if (ch === '"') {
                inString = !inString;
                repaired += ch;
            } else if (inString && ch === '\n') {
                repaired += '\\n';
            } else if (inString && ch === '\r') {
                repaired += '\\r';
            } else if (inString && ch === '\t') {
                repaired += '\\t';
            } else {
                repaired += ch;
            }
        }
        try { return JSON.parse(repaired); } catch (error) { return null; }
    }

    function cleanIndustrialSource(raw) {
        return String(raw || '')
            .replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/, '')
            .replace(/\n?```\s*$/, '')
            .trim();
    }

    function extractFencedIndustrialCode(text) {
        if (Date.now() > industrialIntentContextUntil) return '';
        const fencePattern = /```(?:javascript|js|three|threejs|three-live|typescript|ts)?\s*\n([\s\S]*?)```/gi;
        let match;
        while ((match = fencePattern.exec(text))) {
            const code = cleanIndustrialSource(match[1]);
            if (!code) continue;
            if (/<a-(?:entity|box|sphere|cylinder|plane|sky)\b/i.test(code)) continue;
            if (/new\s+THREE\.|scene\.add\s*\(|THREE\.(?:Mesh|Group|Shape|ExtrudeGeometry|BoxGeometry|MeshStandardMaterial|MeshPhysicalMaterial)/.test(code)) {
                return code;
            }
        }
        return '';
    }

    function cleanWorldSource(raw) {
        return String(raw || '')
            .replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/, '')
            .replace(/\n?```\s*$/, '')
            .trim();
    }

    function extractFencedWorldCode(text) {
        if (Date.now() > worldIntentContextUntil && !/write_world_code/i.test(text)) return '';
        const fencePattern = /```(?:html|aframe|a-frame|xml)?\s*\n([\s\S]*?)```/gi;
        let match;
        while ((match = fencePattern.exec(text))) {
            const code = cleanWorldSource(match[1]);
            if (!code) continue;
            if (/<a-(?:entity|box|sphere|cylinder|cone|torus|plane|circle|ring|text|light|tube|image|sky)\b/i.test(code)) {
                return code;
            }
        }
        return '';
    }

    function extractLooseIndustrialCode(text) {
        const normalized = normalizeDsmlMarkup(text);
        const markerIndex = normalized.search(/write_industrial_code/i);
        if (markerIndex < 0) return '';
        const slice = normalized.slice(markerIndex);
        const paramMatch = slice.match(/<\|{2}DSML\|{2}parameter\b[^>]*name\s*=\s*"value"[^>]*>([\s\S]*?)(?:<\/\|{2}DSML\|{2}parameter>|<\/\|{2}DSML\|{2}invoke>|$)/i);
        if (paramMatch) return cleanIndustrialSource(paramMatch[1]);
        const jsonMatch = slice.match(/"value"\s*:\s*"([\s\S]*?)"\s*(?:,\s*"[^"]+"\s*:\s*[^}]*)?}\s*(?:<\/ui_action>|$)/i);
        if (jsonMatch) {
            return cleanIndustrialSource(jsonMatch[1]
                .replace(/\\n/g, '\n')
                .replace(/\\r/g, '\r')
                .replace(/\\t/g, '\t')
                .replace(/\\"/g, '"')
                .replace(/\\\\/g, '\\'));
        }
        return '';
    }

    function extractDsmlActions(text, actions) {
        let cleaned = normalizeDsmlMarkup(text);
        const invokePattern = /<\|{2}DSML\|{2}invoke\s+name\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/\|{2}DSML\|{2}invoke>/gi;
        let invoke;
        while ((invoke = invokePattern.exec(cleaned))) {
            const name = invoke[1];
            const body = invoke[2];
            const args = {};
            const paramPattern = /<\|{2}DSML\|{2}parameter\s+name\s*=\s*"([^"]+)"([^>]*)>([\s\S]*?)<\/\|{2}DSML\|{2}parameter>/gi;
            let param;
            while ((param = paramPattern.exec(body))) {
                args[param[1]] = parseDsmlParameter(param[3], /string\s*=\s*"true"/i.test(param[2] || ''));
            }
            if (name === 'ui_action' || name === 'browser_action') {
                actions.push({ name, arguments: args });
            } else {
                actions.push({ name: 'ui_action', arguments: Object.assign({ action: name }, args) });
            }
        }
        cleaned = cleaned.replace(/<\|{2}DSML\|{2}[\s\S]*?<\/\|{2}DSML\|{2}(?:calls?|tool_calls)>/gi, '');
        cleaned = cleaned.replace(/<\|{2}DSML\|{2}[\s\S]*?<\/\|{2}DSML\|{2}invoke>/gi, '');
        cleaned = cleaned.replace(/<\/?\|{2}DSML\|{2}[^>]*>/gi, '');
        return cleaned.trim();
    }

    function stripDsmlForDisplay(text) {
        const cleaned = normalizeDsmlMarkup(text);
        const start = cleaned.search(/<\/?\|{2}DSML\|{2}|<(?:ui_action|browser_action|industrial_code|world_code|aframe_code|pcb_code|circuit_spec)>/i);
        return start >= 0 ? cleaned.slice(0, start) : cleaned;
    }

    function looksLikeCircuitNetlist(raw) {
        const text = String(raw || '').trim();
        if (!text) return false;
        const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        if (lines.length < 2) return false;
        if (!/^\$\s+\d/.test(lines[0])) return false;
        const elementRe = /^(?:w|r|c|l|v|g|d|z|t|T|a|L|M|O|R|I|s|x|f|m|j|n|[0-9]{2,3})\s+/;
        let elements = 0;
        for (let i = 1; i < lines.length; i++) {
            if (elementRe.test(lines[i])) elements += 1;
        }
        return elements >= 2;
    }

    function cleanCodeFences(raw) {
        return String(raw || '')
            .replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/, '')
            .replace(/\n?```\s*$/, '')
            .trim();
    }

    function extractInlineActions(text) {
        const actions = [];
        const rawText = String(text || '');
        let hasPcbCode = false;
        let hasIndustrialCode = false;
        let hasWorldCode = false;
        const looseIndustrial = extractLooseIndustrialCode(rawText);
        let cleaned = extractDsmlActions(rawText, actions);
        cleaned = cleaned.replace(/<pcb_code>([\s\S]*?)<\/pcb_code>/g, (match, raw) => {
            const code = String(raw || '')
                .replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/, '')
                .replace(/\n?```\s*$/, '')
                .trim();
            if (!code) return '';
            hasPcbCode = true;
            actions.push({ name: 'ui_action', arguments: { action: 'edit_pcb_code', value: code, run: true } });
            return '';
        });

        cleaned = cleaned.replace(/<industrial_code>([\s\S]*?)(?:<\/industrial_code>|$)/gi, (match, raw) => {
            const code = cleanIndustrialSource(raw);
            if (!code) return '';
            hasIndustrialCode = true;
            actions.push({ name: 'ui_action', arguments: { action: 'write_industrial_code', value: code } });
            return '';
        });

        cleaned = cleaned.replace(/<(world_code|aframe_code)>([\s\S]*?)(?:<\/\1>|$)/gi, (match, tag, raw) => {
            const code = cleanWorldSource(raw);
            if (!code) return '';
            hasWorldCode = true;
            actions.push({ name: 'ui_action', arguments: { action: 'write_world_code', value: code } });
            return '';
        });

        cleaned = cleaned.replace(/<circuit_spec>([\s\S]*?)<\/circuit_spec>/g, (match, raw) => {
            const text = String(raw || '')
                .replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/, '')
                .replace(/\n?```\s*$/, '')
                .trim();
            if (!text) return '';
            try {
                const spec = JSON.parse(text);
                actions.push({ name: 'ui_action', arguments: { action: 'build_circuit', circuit: spec } });
                return '';
            } catch {
                return match;
            }
        });

        cleaned = cleaned.replace(/<(ui_action|browser_action)>([\s\S]*?)(?:<\/\1>|$)/gi, (match, name, raw) => {
            const parsed = parseActionJson(raw);
            if (!parsed || typeof parsed !== 'object') return match;
            // 原生工具和 <pcb_code> 同时出现时，以代码块为准，避免写入两次。
            if (name === 'ui_action' && hasPcbCode && normalizeUiActionName(parsed.action) === 'edit_pcb_code') {
                return '';
            }
            if (name === 'ui_action' && hasIndustrialCode && normalizeUiActionName(parsed.action) === 'write_industrial_code') {
                return '';
            }
            if (name === 'ui_action' && hasWorldCode && normalizeUiActionName(parsed.action) === 'write_world_code') {
                return '';
            }
            actions.push({ name, arguments: parsed });
            return '';
        }).trim();

        // 模型有时不调用 build_circuit，而是把完整 CircuitJS 网表/结构 JSON 打印成代码块；
        // 这里把这类代码块提取为真实工具动作，确保电路面板真的被更新。
        cleaned = cleaned.replace(/<(circuitjs|circuit_netlist|netlist)>([\s\S]*?)(?:<\/\1>|$)/gi, (match, tag, raw) => {
            const netlist = cleanCodeFences(raw);
            if (!looksLikeCircuitNetlist(netlist)) return match;
            actions.push({ name: 'ui_action', arguments: { action: 'build_circuit', format: 'circuitjs', netlist } });
            return '';
        }).trim();
        cleaned = cleaned.replace(/```([a-zA-Z0-9_-]*)[ \t]*\n([\s\S]*?)```/g, (match, lang, raw) => {
            const code = String(raw || '').trim();
            const langLower = String(lang || '').toLowerCase();
            if (['circuitjs', 'circuit', 'falstad', 'netlist'].includes(langLower) || looksLikeCircuitNetlist(code)) {
                if (!looksLikeCircuitNetlist(code)) return match;
                actions.push({ name: 'ui_action', arguments: { action: 'build_circuit', format: 'circuitjs', netlist: code } });
                return '';
            }
            if (['json', 'spec', 'circuit_spec', ''].includes(langLower)) {
                try {
                    const parsed = JSON.parse(code);
                    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.components)) {
                        actions.push({ name: 'ui_action', arguments: { action: 'build_circuit', circuit: parsed } });
                        return '';
                    }
                } catch (error) { /* 不是电路 JSON，保留原代码块 */ }
            }
            return match;
        }).trim();

        const fencedIndustrial = actions.some(action => action.name === 'ui_action'
            && normalizeUiActionName(action.arguments?.action) === 'write_industrial_code')
            ? ''
            : extractFencedIndustrialCode(rawText);
        if (fencedIndustrial) {
            hasIndustrialCode = true;
            actions.push({ name: 'ui_action', arguments: { action: 'write_industrial_code', value: fencedIndustrial } });
            cleaned = cleaned.replace(/```(?:javascript|js|three|threejs|three-live|cascade|typescript|ts)?\s*\n[\s\S]*?```/gi, '').trim();
        }
        if (looseIndustrial && !actions.some(action => action.name === 'ui_action'
            && normalizeUiActionName(action.arguments?.action) === 'write_industrial_code')) {
            hasIndustrialCode = true;
            actions.push({ name: 'ui_action', arguments: { action: 'write_industrial_code', value: looseIndustrial } });
        }
        if (looseIndustrial) {
            const codeIndex = cleaned.indexOf(looseIndustrial);
            if (codeIndex >= 0) cleaned = cleaned.slice(0, codeIndex).trim();
            const marker = cleaned.search(/<\|{2}DSML\|{2}invoke|write_industrial_code|<ui_action/i);
            if (marker >= 0) cleaned = cleaned.slice(0, marker).trim();
        }

        const fencedWorld = actions.some(action => action.name === 'ui_action'
            && normalizeUiActionName(action.arguments?.action) === 'write_world_code')
            ? ''
            : extractFencedWorldCode(rawText);
        if (fencedWorld) {
            hasWorldCode = true;
            actions.push({ name: 'ui_action', arguments: { action: 'write_world_code', value: fencedWorld } });
            cleaned = cleaned.replace(/```(?:html|aframe|a-frame|xml)?\s*\n([\s\S]*?)```/gi, (block, raw) => {
                return cleanWorldSource(raw) === fencedWorld ? '' : block;
            }).trim();
        }

        cleaned = cleaned
            .replace(/<\/?\|{2}DSML\|{2}[^>]*>/gi, '')
            .replace(/<\/?(?:ui_action|browser_action)>/gi, '')
            .trim();
        return { text: cleaned, actions };
    }

    async function executeAgentAction(name, args) {
        if (name === 'ui_action') return executeUiAction(args);
        if (name === 'browser_action') return executeBrowserAction(args);
        if (name === 'knowledge_graph_retrieve') return executeKnowledgeGraphRetrieve(args);
        throw new Error(`unknown tool "${name}"`);
    }

    async function executeKnowledgeGraphRetrieve(args = {}) {
        if (typeof window.ZSTP?.retrieveKnowledge !== 'function' && typeof window.ensureCipherModule === 'function') {
            await window.ensureCipherModule('zhishitupu');
        }
        const retriever = window.ZSTP?.retrieveKnowledge;
        if (typeof retriever !== 'function') {
            throw new Error('knowledge graph retriever is not available');
        }
        const result = await retriever({
            query: args.query || '',
            nodeName: args.nodeName || pendingKnowledgeGraphContext?.nodeName || '',
            topK: Number.isFinite(args.topK) ? args.topK : 8
        });
        const localRecords = result?.localRecords || [];
        return {
            message: JSON.stringify(compactKnowledgeGraphResult(result), null, 2),
            tool: 'knowledge_graph_retrieve',
            localCount: localRecords.length,
            topScore: Number(localRecords[0]?.score || 0),
            coverage: Number(result?.diagnostics?.queryCoverage || 0),
            seeds: result?.seeds || []
        };
    }

    function compactKnowledgeGraphResult(result) {
        if (!result || result.error) return result;
        const records = (result.localRecords || []).slice(0, 8).map((record, index) => ({
            citationId: `S${index + 1}`,
            type: record.type,
            title: record.title,
            content: String(record.content || record.snippet || '').slice(0, 1800),
            source: record.source || '',
            evidenceLevel: record.evidenceLevel || '',
            evidenceUsability: record.evidenceUsability || 'claim-supporting',
            graphRelation: record.graphRelation || ''
        }));
        const claims = (result.evidenceGraph?.nodes || [])
            .filter(node => node.type === 'claim')
            .slice(0, 6)
            .map((node, index) => ({
                citationId: `C${index + 1}`,
                statement: String(node.statement || '').slice(0, 1000),
                qualifiers: node.qualifiers
            }));
        return {
            node: result.node,
            graph: {
                path: result.graph?.path || [],
                parent: result.graph?.parent || '',
                children: (result.graph?.children || []).slice(0, 8),
                siblings: (result.graph?.siblings || []).slice(0, 6)
            },
            records,
            claims,
            mode: result.mode || 'local-corpus',
            diagnostics: {
                corpusChunks: result.diagnostics?.corpusChunks,
                queryTokens: result.diagnostics?.queryTokens,
                queryCoverage: result.diagnostics?.queryCoverage,
                seeds: result.diagnostics?.seeds || result.seeds || [],
                searchMs: result.diagnostics?.searchMs
            }
        };
    }

    async function answerWithKnowledgeGraphRetrieval(userText, retrievedMessages) {
        const retrievalText = retrievedMessages.join('\n\n');
        const history = buildConversationMessages();
        const lastIndex = history.length - 1;
        const priorTurns = history[lastIndex]?.role === 'user' ? history.slice(0, lastIndex) : history;
        const followupMessages = [
            ...priorTurns,
            {
                role: 'system',
                content: [
                    'Answer the user in Chinese using the retrieved local Wikipedia/Wikidata context below.',
                    'Write at expert depth. Use established Chinese and English disciplinary terminology; do not invent substitute terms or dilute technical concepts into generic slogans.',
                    'The records marked evidenceLevel=encyclopedia-verbatim are verbatim Wikipedia passages. They are the only evidence that may support concrete factual claims.',
                    'Cite the exact citationId shown on each record in square brackets after the supported sentence, for example [S1]. Cite Wikidata claim records as [C1] and call them structured Wikidata statements, not prose evidence.',
                    'Every factual sentence must be traceable to one of the retrieved records. If the records do not contain the answer, say exactly what is missing instead of filling the gap from memory.',
                    'Never fabricate a paper, metric, date, result or citation. Preserve the source language of technical terms and note when a source is a lead section rather than the full article.',
                    'Distinguish Wikipedia article statements, Wikidata structured claims, and your own synthesis. Do not present synthesis as a quoted source claim.',
                    'Do not print external URLs, revision ids, license notices or source-button instructions; citation ids such as [S1] are sufficient.',
                    'Do not mention internal JSON or retrieval implementation details unless the user asks.',
                    '',
                    'Retrieved local corpus records:',
                    retrievalText
                ].join('\n')
            },
            { role: 'user', content: userText }
        ];
        const loader = showLoading('正在整理知识回答…');
        try {
            const payload = { messages: followupMessages, stream: true };
            Object.assign(payload, getAgentReasoningPayload());
            if (AGENT_MODEL) payload.model = AGENT_MODEL;
            const res = await fetch(AGENT_API_URL, {
                method: 'POST',
                headers: buildUsageHeaders(),
                body: JSON.stringify(payload)
            });
            loader.remove();
            if (!res.ok) {
                const errorText = await res.text().catch(() => '');
                addMsg('ai', `**[Error]** API request failed after retrieval: ${res.status}${errorText ? `\n\n${errorText.slice(0, 500)}` : ''}`);
                rememberAssistant(`上一轮检索回答请求失败（HTTP ${res.status}）。`);
                return;
            }
            const { reply, reasoning } = await readStream(res, false);
            rememberAssistant(reply || emptyReplyNote(reasoning));
        } catch (err) {
            loader.remove();
            addMsg('ai', `**[Network Error]** ${err.message}`);
            rememberAssistant(`上一轮检索回答网络异常：${err.message}`);
        }
    }

    function executeUiAction(args) {
        const action = normalizeUiActionName(args.action);
        const target = normalizeTarget(resolveActionTarget(args, action));
        const value = String(args.value ?? args.text ?? args.content ?? args.input ?? '');

        switch (action) {
            case 'navigate_section':
                return navigateSection(target, args.reason);
            case 'switch_submodule':
                return switchSubmodule(target, args.reason);
            case 'switch_contact_submodule':
                return switchContactSubmodule(target, args.reason);
            case 'open_logic_puzzle':
                return openLogicPuzzle(target, args.reason);
            case 'open_space_puzzle':
                return openSpacePuzzle(target, args.reason);
            case 'set_value':
                return setValue(target, value, Boolean(args.append), args.reason);
            case 'click':
                return clickElement(target, args.reason);
            case 'search':
                return searchCards(value || target, args.reason);
            case 'clear_search':
                return searchCards('', args.reason);
            case 'highlight':
                return highlightElement(target, args.reason);
            case 'scroll_to':
                return scrollToElement(target, args.reason);
            case 'focus':
                return focusElement(target, args.reason);
            case 'select_option':
                return selectOption(target, value, args.reason);
            case 'press_key':
                return pressKey(target, args.key || value, args.reason);
            case 'snapshot':
                return snapshotPage(args.reason);
            case 'batch':
                return executeUiBatch(args.steps, args.reason);
            case 'generate_world':
                return generateWorld(args);
            case 'edit_pcb_code':
                return editPcbCode(args);
            case 'read_pcb_code':
                return readPcbCode(args);
            case 'build_circuit':
                return buildCircuit(args);
            case 'adjust_circuit_layout':
                return adjustCircuitLayout(args);
            case 'read_circuit':
                return readCircuit(args);
            case 'run_circuit':
                return runCircuit(args);
            case 'stop_circuit':
                return stopCircuit(args);
            case 'circuit_preview':
                return circuitPreview(args);
            case 'circuit_blocks':
                return circuitBlocks(args);
            case 'list_circuit_templates':
                return listCircuitTemplates(args);
            case 'read_circuit_template':
                return readCircuitTemplate(args);
            case 'circuit_components':
                return circuitComponents(args);
            case 'write_world_code':
                return writeWorldCode(args);
            case 'read_world_code':
                return readWorldCode(args);
            case 'run_world_code':
                return runWorldCode(args);
            case 'world_status':
                return worldStatus(args);
            case 'world_reference':
                return worldReference(args);
            case 'write_industrial_code':
                return writeIndustrialCode(args);
            case 'read_industrial_code':
                return readIndustrialCode(args);
            case 'run_industrial_code':
                return runIndustrialCode(args);
            case 'industrial_status':
                return industrialStatus(args);
            case 'industrial_reference':
                return industrialReference(args);
            default:
                throw new Error(`unknown action "${action}"`);
        }
    }

    /* --------------------------------------------------------------
       世界模型（A-Frame）：工具入口、状态与参考
       旧的 World Labs / Marble 生成逻辑已移除；世界由 Agentmaster 编写
       声明式 A-Frame HTML，并由 worldmodel 页面清理、渲染、保存。
       -------------------------------------------------------------- */

    function stripWorldCodeFence(code) {
        return cleanWorldSource(code);
    }

    async function prepareWorldLab(reason) {
        navigateSection('jianmoshiyanshi', reason);
        if (typeof window.ensureCipherModule === 'function') {
            try {
                await window.ensureCipherModule('jianmoshiyanshi');
            } catch (error) {
                // 模块可能已加载，继续检查桥接。
            }
        }
        if (typeof window.initModelingLab === 'function') {
            window.initModelingLab();
        }
        if (typeof window.modelingLabShowView === 'function') {
            window.modelingLabShowView('world');
        }
        const started = Date.now();
        let bridge = null;
        while (Date.now() - started < 25000) {
            if (window.worldModelBridge
                && typeof window.worldModelBridge.writeCode === 'function'
                && typeof window.worldModelBridge.ensureReady === 'function') {
                bridge = window.worldModelBridge;
                break;
            }
            await new Promise(resolve => setTimeout(resolve, 200));
        }
        if (!bridge) throw new Error('世界模型模块未就绪：A-Frame 工作台桥接未加载');
        const ready = await bridge.ensureReady(60000);
        if (!ready || !ready.ready) throw new Error('世界模型（A-Frame）工作台尚未就绪');
        return bridge;
    }

    function formatWorldResult(result, html) {
        const errors = Array.isArray(result?.errors) ? result.errors : [];
        const warnings = Array.isArray(result?.warnings) ? result.warnings : [];
        const skipped = Array.isArray(result?.skipped) ? result.skipped : [];
        const lines = [
            `执行状态：${result?.success ? '成功' : '失败'}`,
            `HTML 长度：${String(html || '').length} 字符`,
            `实体数量：${result?.stats?.entities ?? 0}`,
            `作品名称：${result?.displayName || 'A-Frame 世界'}`,
            `作品库保存：${result?.saved ? '已保存' : '仅展示'}`
        ];
        if (warnings.length) lines.push(`清理提示：${warnings.slice(0, 6).join('；')}`);
        if (skipped.length) lines.push(`已忽略标签：${skipped.join('、')}`);
        if (errors.length) lines.push(`错误：\n${errors.slice(0, 8).join('\n')}`);
        if (!result?.success) lines.push('请修正 A-Frame HTML 后再次调用 write_world_code。');
        return lines.join('\n');
    }

    async function writeWorldCode(args = {}) {
        const raw = stripWorldCodeFence(args.value ?? args.code ?? args.html ?? args.content ?? args.htmlCode ?? args.text ?? '');
        if (!raw.trim()) throw new Error('write_world_code requires the complete A-Frame HTML fragment in value');
        const bridge = await prepareWorldLab(args.reason);
        addToolMsg('正在写入 A-Frame 世界并渲染...');
        const result = await bridge.writeCode(raw, {
            displayName: args.displayName || args.name || '',
            prompt: args.prompt || args.description || ''
        });
        if (!result || typeof result !== 'object') throw new Error('A-Frame 世界工作台未返回执行结果');
        const errors = Array.isArray(result.errors) ? result.errors : [];
        const failed = result.success === false || errors.length > 0;
        return ok(`A-Frame 世界已提交。\n${formatWorldResult(result, raw)}`, args.reason, {
            success: !failed,
            mustRepair: failed
        });
    }

    async function readWorldCode(args = {}) {
        const bridge = await prepareWorldLab(args.reason);
        const code = await bridge.readCode();
        return ok(`当前 A-Frame 世界代码（${String(code || '').length} 字符）：\n\`\`\`html\n${code}\n\`\`\``, args.reason);
    }

    async function runWorldCode(args = {}) {
        const provided = args.value ?? args.code ?? args.html ?? args.content ?? args.htmlCode ?? args.text;
        if (String(provided || '').trim()) return writeWorldCode(args);
        const bridge = await prepareWorldLab(args.reason);
        addToolMsg('正在重新渲染当前 A-Frame 世界...');
        const result = await bridge.runCode('', {});
        const errors = Array.isArray(result?.errors) ? result.errors : [];
        const failed = !result || result.success === false || errors.length > 0;
        const code = await bridge.readCode();
        return ok(`A-Frame 世界已重新渲染。\n${formatWorldResult(result, code)}`, args.reason, {
            success: !failed,
            mustRepair: failed
        });
    }

    async function worldStatus(args = {}) {
        const bridge = await prepareWorldLab(args.reason);
        const status = await bridge.status();
        const active = status.active
            ? `${status.active.displayName}（${status.active.source === 'legacy' ? '已生成模型' : 'A-Frame'}）`
            : '未选择';
        return ok([
            `世界模型引擎：A-Frame（${status.engineReady ? '已就绪' : '初始化中'}）`,
            `当前世界：${active}`,
            `代码长度：${status.codeLength} 字符`,
            `A-Frame 作品：${status.worlds} 个`,
            `保留展示的已生成模型：${status.legacyCount} 个`,
            `错误数量：${Array.isArray(status.errors) ? status.errors.length : 0}`
        ].join('\n'), args.reason);
    }

    async function worldReference(args = {}) {
        const bridge = await prepareWorldLab(args.reason);
        const quickStart = await bridge.getQuickStart();
        return ok(`A-Frame 世界作者指南：\n\`\`\`json\n${JSON.stringify(quickStart, null, 2)}\n\`\`\``, args.reason);
    }

    /** 兼容旧 generate_world：现在只接受 A-Frame HTML，不再调用旧世界模型生成接口。 */
    async function generateWorld(args = {}) {
        const code = args.html ?? args.value ?? args.code ?? args.content ?? '';
        if (String(code || '').trim()) {
            return writeWorldCode({ ...args, value: code });
        }
        return ok('世界模型已切换为 A-Frame，不再调用旧世界模型生成服务。请先编写完整的 A-Frame HTML 片段，再调用 write_world_code 应用并展示。', args.reason, {
            success: false,
            mustRepair: true
        });
    }

    function waitForWindowFunction(name, timeoutMs) {
        return new Promise(resolve => {
            const started = Date.now();
            (function check() {
                if (typeof window[name] === 'function') {
                    resolve(window[name]);
                    return;
                }
                if (Date.now() - started > timeoutMs) {
                    resolve(null);
                    return;
                }
                setTimeout(check, 150);
            })();
        });
    }

    async function preparePcbLab(reason) {
        navigateSection('electroniclab', reason);
        if (typeof window.ensureCipherModule === 'function') {
            try {
                await window.ensureCipherModule('electroniclab');
            } catch (error) {
                // 模块已加载但初始化失败时继续尝试使用已存在的桥接。
            }
        }
    }

    function replaceTsxTags(code, tagName, replacer) {
        const pattern = new RegExp('<' + tagName + '\\b', 'g');
        let result = '';
        let last = 0;
        let match;
        while ((match = pattern.exec(code))) {
            const start = match.index;
            let quote = null;
            let end = -1;
            for (let i = start + 1; i < code.length; i++) {
                const ch = code[i];
                if (quote) {
                    if (ch === quote) quote = null;
                } else if (ch === '"' || ch === "'") {
                    quote = ch;
                } else if (ch === '>') {
                    end = i + 1;
                    break;
                }
            }
            if (end < 0) break;
            const tag = code.slice(start, end);
            result += code.slice(last, start) + replacer(tag);
            last = end;
            pattern.lastIndex = end;
        }
        result += code.slice(last);
        return result;
    }

    function normalizePcbTsx(code) {
        const notes = [];
        let next = String(code || '');
        next = replaceTsxTags(next, 'trace', tag => {
            if (!/\sthickness=/.test(tag)) return tag;
            notes.push('trace thickness → width');
            if (/\swidth=/.test(tag)) return tag.replace(/\sthickness="[^"]*"/, '');
            return tag.replace(/\sthickness=/, ' width=');
        });
        next = replaceTsxTags(next, 'fiducial', tag => {
            if (/\bpadDiameter=/.test(tag) || !/\/>$/.test(tag)) return tag;
            notes.push('fiducial 补 padDiameter');
            return tag.replace(/\s*\/>$/, ' padDiameter="1mm" />');
        });
        next = replaceTsxTags(next, 'testpoint', tag => {
            if (!/\bfootprint="testpoint"/.test(tag)) return tag;
            notes.push('testpoint footprint → footprintVariant');
            const without = tag.replace(/\s*footprint="testpoint"/, '');
            if (/\bfootprintVariant=/.test(without)) return without;
            return without.replace(/<testpoint\b/, '<testpoint footprintVariant="pad"');
        });
        next = replaceTsxTags(next, 'silkscreentext', tag => {
            if (!/fontSize=\{/.test(tag)) return tag;
            notes.push('silkscreentext fontSize 补单位');
            return tag.replace(/fontSize=\{(\d+(?:\.\d+)?)\}/, 'fontSize="$1mm"');
        });
        return { code: next, notes: Array.from(new Set(notes)) };
    }

    function autoRepairPcbPlacement(code, errors) {
        const notes = [];
        let next = code;
        (errors || []).forEach(line => {
            const match = String(line).match(/Component\s+(\S+)\s+extends outside board boundaries by\s+([\d.]+)mm\.\s*Try moving it\s+([\d.]+)mm\s+(right|left|up|down)/i);
            if (!match) return;
            const name = match[1].replace(/["']/g, '');
            const axis = /right|left/i.test(match[4]) ? 'pcbX' : 'pcbY';
            const delta = parseFloat(match[3]) * (/right|up/i.test(match[4]) ? 1 : -1);
            const safeName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const tagRe = new RegExp('<([a-zA-Z][\\w-]*)\\b[^>]*\\bname="' + safeName + '"[^>]*>');
            const before = next;
            next = next.replace(tagRe, tag => {
                const attrRe = new RegExp('\\b' + axis + '=\\{(-?[\\d.]+)\\}');
                if (attrRe.test(tag)) {
                    return tag.replace(attrRe, (full, value) => `${axis}={${(parseFloat(value) + delta).toFixed(2)}}`);
                }
                const stringRe = new RegExp('\\b' + axis + '="(-?[\\d.]+)mm"');
                if (stringRe.test(tag)) {
                    return tag.replace(stringRe, (full, value) => `${axis}="${(parseFloat(value) + delta).toFixed(2)}mm"`);
                }
                return tag;
            });
            if (next !== before) notes.push(`${name} ${axis} ${delta > 0 ? '+' : ''}${delta.toFixed(2)}mm`);
        });
        return { code: next, notes: notes, changed: next !== code };
    }

    async function editPcbCode(args = {}) {
        const rawCode = String(args.value ?? args.code ?? args.content ?? args.tsx ?? args.text ?? '')
            .replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/, '')
            .replace(/\n?```\s*$/, '');
        if (!rawCode.trim()) throw new Error('edit_pcb_code requires the full TSX code in value');
        const normalized = normalizePcbTsx(rawCode);
        let code = normalized.code;
        await preparePcbLab(args.reason);
        const writePcbCode = await waitForWindowFunction('electronicLabWritePcbCode', 15000);
        if (!writePcbCode) throw new Error('电子实验室模块未就绪，无法写入 PCB 代码');
        addToolMsg('正在写入 main.tsx 并等待 PCB 引擎渲染检查...');
        let result = await writePcbCode(code, { run: args.run !== false, reason: args.reason || '' });
        if (!result || result.ok === false) throw new Error(result?.message || 'PCB TSX 写入失败');
        let repairRounds = 0;
        while (result.errorCount > 0 && repairRounds < 2) {
            const repair = autoRepairPcbPlacement(code, result.errors);
            if (!repair.changed) break;
            code = repair.code;
            normalized.notes.push(...repair.notes);
            addToolMsg('PCB 引擎报告越界，正在自动微调位置并重跑...');
            result = await writePcbCode(code, { run: args.run !== false, reason: args.reason || '' });
            repairRounds += 1;
        }
        const errors = Array.isArray(result.errors) ? result.errors : [];
        const errorCount = Number.isFinite(result.errorCount) ? result.errorCount : errors.length;
        const fixNote = normalized.notes.length ? `\n已自动修正语法：${normalized.notes.join('；')}` : '';
        const suffix = errorCount
            ? `\nPCB 引擎报告 ${errorCount} 条错误：\n${errors.slice(0, 10).join('\n')}\n请修正 TSX 后重新调用 edit_pcb_code。`
            : '';
        return ok((result.message || `已写入 PCB TSX（${code.length} 字符）`) + fixNote + suffix, args.reason);
    }

    async function readPcbCode(args = {}) {
        await preparePcbLab(args.reason);
        const readPcb = await waitForWindowFunction('electronicLabReadPcbCode', 15000);
        if (!readPcb) throw new Error('电子实验室模块未就绪，无法读取 PCB 代码');
        const result = await readPcb();
        if (!result || result.ok === false) throw new Error(result?.message || 'PCB TSX 读取失败');
        const code = String(result.code || '');
        const errors = Array.isArray(result.errors) ? result.errors : [];
        const errorCount = Number.isFinite(result.errorCount) ? result.errorCount : errors.length;
        const status = errorCount
            ? `\nPCB 引擎错误（${errorCount}）：\n${errors.slice(0, 10).join('\n')}`
            : (result.engineReady ? '\nPCB 引擎已就绪，当前无渲染错误。' : '\nPCB 引擎仍在加载。');
        return ok(`当前 main.tsx（${code.length} 字符）：\n\`\`\`tsx\n${code}\n\`\`\`${status}`, args.reason);
    }

    function stripIndustrialCodeFence(code) {
        return String(code || '')
            .replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/, '')
            .replace(/\n?```\s*$/, '');
    }

    async function prepareIndustrialLab(reason) {
        navigateSection('jianmoshiyanshi', reason);
        if (typeof window.ensureCipherModule === 'function') {
            try {
                await window.ensureCipherModule('jianmoshiyanshi');
            } catch (error) {
                // 模块可能已加载，继续检查桥接函数。
            }
        }
        if (typeof window.initModelingLab === 'function') {
            window.initModelingLab();
        }
        if (typeof window.modelingLabShowView === 'function') {
            window.modelingLabShowView('industrial');
        }
        const started = Date.now();
        while (Date.now() - started < 25000) {
            if (window.industrialCadBridge && typeof window.industrialCadBridge.runCode === 'function') {
                try {
                    const ready = await window.industrialCadBridge.ensureReady(60000);
                    if (ready && ready.ready) return window.industrialCadBridge;
                } catch (error) {
                    throw new Error('工业建模（Three.js）未就绪：' + error.message);
                }
            }
            await new Promise(resolve => setTimeout(resolve, 200));
        }
        throw new Error('工业建模模块未就绪：Three.js 工作台桥接未加载');
    }

    function formatIndustrialExecution(result, code) {
        const errors = Array.isArray(result?.errors) ? result.errors : [];
        const logs = Array.isArray(result?.logs) ? result.logs : [];
        const warnings = Array.isArray(result?.warnings) ? result.warnings : [];
        const stats = result?.stats || null;
        const formatLine = item => typeof item === 'string' ? item : JSON.stringify(item);
        const lines = [
            `执行状态：${result?.success ? '成功' : '存在错误'}`,
            `代码长度：${String(code || '').length} 字符`,
            `错误数量：${errors.length}`
        ];
        if (stats) {
            lines.push(`场景统计：${stats.meshCount ?? 0} 个网格 / ${stats.nodeCount ?? 0} 个节点 / ${stats.vertexCount ?? 0} 个顶点 / ${stats.triangleCount ?? 0} 个三角面`);
        }
        if (Number.isFinite(result?.compileMs)) lines.push(`编译耗时：${Math.round(result.compileMs)} ms`);
        if (warnings.length) lines.push(`警告：${warnings.slice(0, 8).map(formatLine).join(' | ')}`);
        if (logs.length) lines.push(`日志：${logs.slice(-8).map(formatLine).join(' | ')}`);
        if (errors.length) lines.push(`错误：\n${errors.slice(0, 12).map(formatLine).join('\n')}`);
        if (!result?.success) lines.push('请修正 Three.js 代码后再次调用 write_industrial_code；可用 industrial_reference 查看受限的 Three.js 写法和示例。');
        return lines.join('\n');
    }

    async function writeIndustrialCode(args = {}) {
        const code = stripIndustrialCodeFence(args.value ?? args.code ?? args.content ?? args.script ?? args.text ?? '');
        if (!code.trim()) throw new Error('write_industrial_code requires the full Three.js scene script in value');
        const bridge = await prepareIndustrialLab(args.reason);
        addToolMsg('正在写入 Three.js 建模代码并在 Three-Live 沙箱中执行...');
        const result = await bridge.runCode(code, args.timeoutMs || 120000);
        if (!result || typeof result !== 'object') throw new Error('Three.js 工业建模工作台未返回执行结果');
        const executionErrors = Array.isArray(result.errors) ? result.errors : [];
        return ok(`Three.js 工业建模已执行。\n${formatIndustrialExecution(result, code)}`, args.reason, {
            success: result.success !== false,
            mustRepair: result.success === false || executionErrors.length > 0
        });
    }

    async function readIndustrialCode(args = {}) {
        const bridge = await prepareIndustrialLab(args.reason);
        const code = await bridge.readCode();
        return ok(`当前 Three.js 工业建模代码（${String(code || '').length} 字符）：\n\`\`\`javascript\n${code}\n\`\`\``, args.reason);
    }

    async function runIndustrialCode(args = {}) {
        const providedCode = args.value ?? args.code ?? args.content ?? args.script ?? args.text;
        if (String(providedCode || '').trim()) {
            return writeIndustrialCode(args);
        }
        const bridge = await prepareIndustrialLab(args.reason);
        addToolMsg('正在重新执行当前 Three.js 工业建模代码...');
        const result = await bridge.evaluate();
        return ok(`Three.js 工业建模已重新执行当前代码。\n${formatIndustrialExecution(result, await bridge.readCode())}`, args.reason, {
            success: result?.success !== false,
            mustRepair: result?.success === false
        });
    }

    async function industrialStatus(args = {}) {
        const bridge = await prepareIndustrialLab(args.reason);
        const status = await bridge.status();
        const stats = status.stats;
        return ok([
            `工业建模引擎：Three.js + Three-Live 沙箱（${status.engineReady ? '已就绪' : '加载中'}）`,
            `编译中：${status.workerWorking ? '是' : '否'}`,
            `代码长度：${status.codeLength} 字符`,
            `场景网格：${stats ? (stats.meshCount ?? 0) : 0} 个`,
            `错误数量：${Array.isArray(status.errors) ? status.errors.length : 0}`
        ].join('\n'), args.reason);
    }

    async function industrialReference(args = {}) {
        const bridge = await prepareIndustrialLab(args.reason);
        const quickStart = await bridge.getQuickStart();
        return ok(`Three.js / Three-Live 工业建模作者指南：\n\`\`\`json\n${JSON.stringify(quickStart, null, 2)}\n\`\`\``, args.reason);
    }

    async function prepareCircuitLab(reason) {
        navigateSection('electroniclab', reason);
        if (typeof window.ensureCipherModule === 'function') {
            try {
                await window.ensureCipherModule('electroniclab');
            } catch (error) {
                // 模块已加载但初始化失败时继续尝试使用已存在的桥接。
            }
        }
    }

    function formatCircuitReadings(readings) {
        return (readings || []).slice(0, 12).map(item => {
            const name = item.name || item.type || 'element';
            const info = (item.info || []).slice(0, 5).join(' ');
            return `${name}: ${info || '无读数'}`;
        }).join('\n');
    }

    function parseCircuitSpec(args = {}) {
        let spec = args.format === 'circuitjs'
            ? (args.netlist ?? args.value ?? args.text ?? args.circuit ?? args.spec ?? args.plan)
            : (args.circuit ?? args.spec ?? args.plan ?? args.value ?? args.text ?? args.netlist);
        if (args.format === 'circuitjs' && spec && typeof spec === 'object') {
            spec = spec.netlist ?? spec.code ?? spec.value ?? spec;
        }
        if (!spec && args.components !== undefined) {
            let components = args.components;
            if (typeof components === 'string') {
                try { components = JSON.parse(components); } catch (error) { /* 保留原始字符串 */ }
            }
            if (Array.isArray(components)) spec = { title: args.title || '', components };
        }
        if (typeof spec === 'string' && args.format !== 'circuitjs') {
            const trimmed = spec.trim();
            if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                try { spec = JSON.parse(trimmed); } catch (error) { /* 保留原始字符串 */ }
            }
        }
        return spec;
    }

    function summarizeCircuitLayout(result) {
        const netlist = typeof result?.netlist === 'string' ? result.netlist : '';
        const issues = [];
        const tags = new Set(['v', 'r', 'c', 'l', 'd', '162', '159', 'i']);
        let hCount = 0;
        let vCount = 0;
        let wireSegments = 0;
        let wireLength = 0;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        const boxes = [];
        const compXs = [];
        const compYs = [];
        const wireSegs = [];
        netlist.split('\n').forEach(line => {
            const parts = String(line || '').trim().split(/\s+/);
            const tag = parts[0];
            if (!tag || tag === '$') return;
            const x1 = Number(parts[1]);
            const y1 = Number(parts[2]);
            const x2 = Number(parts[3]);
            const y2 = Number(parts[4]);
            if ([x1, y1].every(Number.isFinite)) {
                minX = Math.min(minX, x1); minY = Math.min(minY, y1);
                maxX = Math.max(maxX, x1); maxY = Math.max(maxY, y1);
            }
            if ([x2, y2].every(Number.isFinite)) {
                minX = Math.min(minX, x2); minY = Math.min(minY, y2);
                maxX = Math.max(maxX, x2); maxY = Math.max(maxY, y2);
            }
            if (tag === 'w') {
                wireSegments += 1;
                wireLength += Math.abs(x2 - x1) + Math.abs(y2 - y1);
                if ([x1, y1, x2, y2].every(Number.isFinite)) wireSegs.push({ x1, y1, x2, y2 });
                return;
            }
            if (!tags.has(tag)) return;
            if (![x1, y1, x2, y2].every(Number.isFinite)) return;
            if (y1 === y2 && x1 !== x2) hCount += 1;
            else if (x1 === x2 && y1 !== y2) vCount += 1;
            compXs.push(x1, x2);
            compYs.push(y1, y2);
            boxes.push({
                x1: Math.min(x1, x2) - 8, y1: Math.min(y1, y2) - 8,
                x2: Math.max(x1, x2) + 8, y2: Math.max(y1, y2) + 8
            });
        });
        let overlapCount = 0;
        for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
                const a = boxes[i];
                const b = boxes[j];
                if (a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1) overlapCount += 1;
            }
        }
        const width = Number.isFinite(maxX - minX) && maxX >= minX ? Math.round(maxX - minX) : 0;
        const height = Number.isFinite(maxY - minY) && maxY >= minY ? Math.round(maxY - minY) : 0;
        const componentCount = hCount + vCount;
        let maxXGap = 0, maxXGapFrom = null, maxXGapTo = null;
        let maxYGap = 0, maxYGapFrom = null, maxYGapTo = null;
        const sortedXs = Array.from(new Set(compXs)).sort((a, b) => a - b);
        const sortedYs = Array.from(new Set(compYs)).sort((a, b) => a - b);
        for (let i = 1; i < sortedXs.length; i++) {
            const gap = sortedXs[i] - sortedXs[i - 1];
            if (gap > maxXGap) { maxXGap = gap; maxXGapFrom = sortedXs[i - 1]; maxXGapTo = sortedXs[i]; }
        }
        for (let i = 1; i < sortedYs.length; i++) {
            const gap = sortedYs[i] - sortedYs[i - 1];
            if (gap > maxYGap) { maxYGap = gap; maxYGapFrom = sortedYs[i - 1]; maxYGapTo = sortedYs[i]; }
        }
        let wireCrossings = 0;
        for (let i = 0; i < wireSegs.length; i++) {
            const h = wireSegs[i];
            if (h.y1 !== h.y2) continue;
            for (let j = 0; j < wireSegs.length; j++) {
                const v = wireSegs[j];
                if (v.x1 !== v.x2) continue;
                const hx1 = Math.min(h.x1, h.x2), hx2 = Math.max(h.x1, h.x2);
                const vy1 = Math.min(v.y1, v.y2), vy2 = Math.max(v.y1, v.y2);
                if (v.x1 > hx1 && v.x1 < hx2 && h.y1 > vy1 && h.y1 < vy2) wireCrossings += 1;
            }
        }
        if (componentCount >= 4 && overlapCount > 0) {
            issues.push(`布局问题：检测到 ${overlapCount} 处元件位置重叠，请调整坐标或朝向`);
        }
        if (componentCount >= 4 && vCount === 0) {
            issues.push('布局问题：所有元件都是横向排列，没有竖向元件，请按支路方向混合使用竖向和横向元件');
        }
        if (componentCount >= 4 && maxXGap > 224) {
            issues.push(`布局过于松散：元件之间最大横向空白带约 ${maxXGap}px（x=${maxXGapFrom}→${maxXGapTo}），请收紧列间距避免大面积空白`);
        }
        if (componentCount >= 4 && maxYGap > 224) {
            issues.push(`布局过于松散：元件之间最大纵向空白带约 ${maxYGap}px（y=${maxYGapFrom}→${maxYGapTo}），请收紧行间距避免大面积空白`);
        }
        if (componentCount >= 6 && width > 0 && height > 0 && (width / height > 5 || height / width > 5)) {
            issues.push(`布局警告：画布过于狭长（约 ${width}×${height}），建议重排元件让比例更均衡`);
        }
        return {
            hCount, vCount, overlapCount, width, height,
            maxXGap, maxYGap, wireCrossings,
            wireSegments, wireLength: Math.round(wireLength),
            summary: `横向元件 ${hCount} / 竖向元件 ${vCount}，画布约 ${width}×${height}，元件重叠 ${overlapCount} 处，导线 ${wireSegments} 段、交叉 ${wireCrossings} 处，最大横向空白带 ${maxXGap}px、纵向空白带 ${maxYGap}px`,
            issues
        };
    }

    function auditCircuitResult(result) {
        const issues = [];
        const warnings = (result?.warnings || []).map(item => String(item)).filter(Boolean);
        warnings.forEach(item => {
            if (/(反向偏置|未连接|悬空|短路|无法解析|不支持|缺少|没有电流)/.test(item)) issues.push(item);
        });
        const readings = Array.isArray(result?.readings) ? result.readings : [];
        readings.forEach(item => {
            const name = String(item?.name || '');
            const type = String(item?.type || '');
            const infoText = Array.isArray(item?.info) ? item.info.join(' ') : String(item?.info || '');
            if (!/(LED|light|灯|diode|led)/i.test(`${name} ${type} ${infoText}`)) return;
            const match = infoText.match(/\bI\s*=\s*(-?\d+(?:\.\d+)?)\s*(mA|µA|uA|A)/i);
            if (!match) return;
            let currentMa = parseFloat(match[1]);
            const unit = match[2];
            if (unit === 'A') currentMa *= 1000;
            else if (unit === 'µA' || unit === 'uA') currentMa /= 1000;
            if (!Number.isFinite(currentMa) || currentMa < 0.5) {
                issues.push(`${name || 'LED'} 正向电流不足或反向偏置（I=${Number.isFinite(currentMa) ? currentMa.toFixed(3) : match[1]}mA），需要检查阳极/阴极与限流支路。`);
            }
        });
        return Array.from(new Set(issues));
    }

    async function buildCircuit(args = {}) {
        let spec;
        let format = args.format;
        if (args.block) {
            const block = await resolveCircuitBlock(args.block);
            if (block.kind === 'spec' && block.spec) {
                spec = Object.assign({ title: args.title || block.name }, block.spec);
                format = 'spec';
            } else {
                const tpl = await resolveCircuitTemplate(block.file || block.id);
                spec = { netlist: tpl.text, title: args.title || block.name || tpl.title };
                format = 'circuitjs';
            }
        } else if (args.template) {
            const tpl = await resolveCircuitTemplate(args.template);
            spec = { netlist: tpl.text, title: args.title || tpl.title };
            format = 'circuitjs';
        } else {
            spec = parseCircuitSpec(args);
        }
        if (!spec) throw new Error('build_circuit requires a complete CircuitJS netlist in netlist (or value) with format circuitjs');
        if (!format && typeof spec === 'string' && /^\s*\$/.test(spec)) {
            format = 'circuitjs';
        }
        let buildSignature = '';
        try { buildSignature = JSON.stringify({ format: format || '', spec: typeof spec === 'string' ? spec : spec, block: args.block || '', template: args.template || '' }); } catch (error) { buildSignature = ''; }
        const turnBuildState = window.__agentmasterTurnBuildState || (window.__agentmasterTurnBuildState = { success: false });
        if (turnBuildState.success) {
            try {
                await prepareCircuitLab(args.reason);
                const adjust = await waitForWindowFunction('electronicLabAdjustCircuitLayout', 15000);
                if (adjust) {
                    const adjusted = await adjust({ run: args.run !== false, timeoutMs: 20000 });
                    if (adjusted && adjusted.ok !== false) {
                        const warnings = (adjusted.warnings || []).filter(Boolean).join('；');
                        const readings = formatCircuitReadings(adjusted.readings);
                        const text = adjusted.changed === false
                            ? '本轮已成功搭建电路，第二次请求已转为布局检查：当前布局已紧凑，无需重复搭建。'
                            : '本轮已成功搭建电路，第二次请求已转为流式布局移动调整（未重复搭建）。';
                        return ok([text, warnings, readings].filter(Boolean).join('\n'), args.reason, { skippedBuild: true, adjustedLayout: adjusted.changed !== false });
                    }
                }
            } catch (error) { /* 回退为直接拒绝重复搭建 */ }
            return ok('本轮电路已成功搭建完成，按工程规则不会重复 build_circuit。请直接回答用户。', args.reason, { skipped: true });
        }
        const cachedBuild = window.__agentmasterLastCircuitBuild;
        if (buildSignature && cachedBuild && cachedBuild.signature === buildSignature && cachedBuild.result && Date.now() - cachedBuild.at < 60000) {
            return Object.assign({}, cachedBuild.result, { message: '当前电路已是最新搭建结果，已跳过重复搭建，无需再重建。\n' + cachedBuild.result.message });
        }
        await prepareCircuitLab(args.reason);
        const build = await waitForWindowFunction('electronicLabBuildCircuit', 15000);
        if (!build) throw new Error('电子实验室模块未就绪，无法搭建电路');
        const result = await build(spec, {
            format: format,
            run: args.run !== false,
            reason: args.reason || '',
            progressive: args.progressive !== false && format !== 'circuitjs'
        });
        if (!result || result.ok === false) throw new Error(result?.message || '电路搭建失败');
        const readings = formatCircuitReadings(result.readings);
        const warnings = (result.warnings || []).filter(Boolean).join('；');
        const componentCount = Number.isFinite(result.componentCount) ? result.componentCount : (result.readings || []).length;
        const netCount = Number.isFinite(result.netCount) ? result.netCount : 0;
        const layoutInfo = summarizeCircuitLayout(result);
        const summary = `已搭建「${result.title || 'Agentmaster 电路'}」：${componentCount} 个元件 / ${netCount} 个网络，${result.running === false ? '仿真未能运行' : '仿真已运行'}。`;
        const electricalIssues = auditCircuitResult(result);
        if (result.running === false) {
            electricalIssues.push('仿真未能自动运行：电路可能存在短路、导线环路或未连接端点，请检查网络连接并重试。');
        }
        const layoutIssues = layoutInfo.issues || [];
        const issueText = electricalIssues.length ? `电路校验问题：\n${electricalIssues.map(item => `- ${item}`).join('\n')}` : '';
        const layoutText = layoutIssues.length ? `布局建议（非阻塞，可按需优化）：\n${layoutIssues.map(item => `- ${item}`).join('\n')}` : '';
        const buildResult = ok([summary, `布局自检：${layoutInfo.summary}。`, layoutText, warnings ? `提示：${warnings}` : '', issueText, readings].filter(Boolean).join('\n'), args.reason, {
            success: electricalIssues.length === 0,
            mustRepair: electricalIssues.length > 0
        });
        if (buildSignature) {
            window.__agentmasterLastCircuitBuild = { signature: buildSignature, at: Date.now(), result: buildResult };
        }
        if (electricalIssues.length === 0) {
            turnBuildState.success = true;
        }
        return buildResult;
    }

    async function adjustCircuitLayout(args = {}) {
        const turnAdjustState = window.__agentmasterTurnAdjustState || (window.__agentmasterTurnAdjustState = { count: 0 });
        if (turnAdjustState.count >= 1) {
            return ok('本轮已执行过一次布局调整，请直接查看当前电路截图并回答用户，不要继续重复调整。', args.reason, { skipped: true });
        }
        turnAdjustState.count += 1;
        await prepareCircuitLab(args.reason);
        const adjust = await waitForWindowFunction('electronicLabAdjustCircuitLayout', 15000);
        if (!adjust) throw new Error('电子实验室模块未就绪，无法调整电路布局');
        const result = await adjust({ run: args.run !== false, timeoutMs: 20000 });
        if (!result || result.ok === false) throw new Error(result?.message || '电路布局调整失败');
        const readings = formatCircuitReadings(result.readings);
        const warnings = (result.warnings || []).filter(Boolean).join('；');
        const summary = result.changed === false
            ? '电路布局已经紧凑，无需移动调整。'
            : '已流式移动调整电路布局：压缩空白并对齐边距（未重建电路）。';
        return ok([summary, warnings, readings].filter(Boolean).join('\n'), args.reason);
    }

    async function readCircuit(args = {}) {
        await prepareCircuitLab(args.reason);
        const read = await waitForWindowFunction('electronicLabReadCircuit', 15000);
        if (!read) throw new Error('电子实验室模块未就绪，无法读取电路');
        const result = await read({ timeoutMs: 20000 });
        if (!result || result.ok === false) throw new Error(result?.message || '电路读取失败');
        const netlist = String(result.netlist || '');
        const readings = formatCircuitReadings(result.readings);
        const layoutInfo = summarizeCircuitLayout(result);
        const header = `当前电路「${result.title || '未命名'}」${result.running ? '，仿真运行中' : '，仿真已暂停'}（${netlist.split('\n').filter(Boolean).length} 行网表）：\n布局自检：${layoutInfo.summary}。`;
        return ok(`${header}\n\`\`\`circuitjs\n${netlist.slice(0, 8000)}\n\`\`\`\n${readings}`, args.reason);
    }

    function circuitPreviewSymbol(tag) {
        const map = {
            r: 'R', c: 'C', l: 'L', v: 'V', i: 'I', d: 'D', z: 'Z', '162': 'O', '159': 'S', '160': 'S',
            a: 'A', '165': '5', t: 'T', T: 'M', '178': 'K', '174': 'P', '156': 'C', '150': 'G', '151': 'G',
            L: 'I', M: 'O', g: 'G', w: '·'
        };
        return map[String(tag || '')] || (String(tag || '?').slice(0, 1).toUpperCase());
    }

    function buildCircuitAsciiPreview(netlist) {
        const lines = String(netlist || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const wires = [];
        const grounds = [];
        const elements = [];
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const skip = new Set(['$', 'o', 'h', '38', '&', '?']);
        lines.forEach(line => {
            const parts = line.split(/\s+/);
            const tag = parts[0];
            if (!tag || skip.has(tag) || parts.length < 5) return;
            const x1 = Number(parts[1]), y1 = Number(parts[2]), x2 = Number(parts[3]), y2 = Number(parts[4]);
            if (![x1, y1, x2, y2].every(Number.isFinite)) return;
            minX = Math.min(minX, x1, x2); maxX = Math.max(maxX, x1, x2);
            minY = Math.min(minY, y1, y2); maxY = Math.max(maxY, y1, y2);
            if (tag === 'w') wires.push({ x1, y1, x2, y2 });
            else if (tag === 'g') grounds.push({ x1, y1, x2, y2 });
            else elements.push({ tag, x1, y1, x2, y2, line });
        });
        if (!Number.isFinite(minX) || !Number.isFinite(minY)) return '（当前没有可预览的电路元素）';
        const W = 78, H = 30;
        const spanX = Math.max(64, maxX - minX), spanY = Math.max(64, maxY - minY);
        const grid = Array.from({ length: H }, () => Array(W).fill(' '));
        const gx = x => Math.max(0, Math.min(W - 1, Math.round((x - minX) / spanX * (W - 1))));
        const gy = y => Math.max(0, Math.min(H - 1, Math.round((y - minY) / spanY * (H - 1))));
        function put(x, y, ch) {
            if (x < 0 || x >= W || y < 0 || y >= H) return;
            const cur = grid[y][x];
            if (ch === '+' || (cur !== ' ' && cur !== ch)) grid[y][x] = '+';
            else grid[y][x] = ch;
        }
        wires.forEach(wire => {
            const xa = gx(wire.x1), ya = gy(wire.y1), xb = gx(wire.x2), yb = gy(wire.y2);
            if (ya === yb) {
                for (let x = Math.min(xa, xb); x <= Math.max(xa, xb); x++) put(x, ya, '-');
            } else if (xa === xb) {
                for (let y = Math.min(ya, yb); y <= Math.max(ya, yb); y++) put(xa, y, '|');
            }
        });
        elements.forEach(el => {
            const x = gx((el.x1 + el.x2) / 2), y = gy((el.y1 + el.y2) / 2);
            grid[y][x] = circuitPreviewSymbol(el.tag);
        });
        grounds.forEach(g => {
            const x = gx(g.x1), y = gy(g.y1);
            grid[y][x] = 'G';
        });
        const ascii = grid.map(row => row.join('').replace(/\s+$/, '')).join('\n').replace(/^\n+|\n+$/g, '');
        const counts = {};
        elements.forEach(el => { counts[el.tag] = (counts[el.tag] || 0) + 1; });
        const legend = Object.keys(counts).map(tag => `${circuitPreviewSymbol(tag)}=${tag}(${counts[tag]})`).join(' ');
        const sample = elements.slice(0, 24).map(el => {
            const mx = Math.round((el.x1 + el.x2) / 2), my = Math.round((el.y1 + el.y2) / 2);
            return `${circuitPreviewSymbol(el.tag)}[${el.tag}]@(${mx},${my})`;
        }).join(' ');
        return [
            `ASCII 电路预览（非按比例，帮助理解相对位置/空白区域/布线；实际画布模型看不到）：画布 ${Math.round(maxX - minX)}×${Math.round(maxY - minY)}px`,
            '```',
            ascii,
            '```',
            `图例：${legend || '无元件'}${grounds.length ? ' G=ground' : ''}`,
            sample ? `元件位置：${sample}${elements.length > 24 ? ' …' : ''}` : ''
        ].filter(Boolean).join('\n');
    }

    async function circuitPreview(args = {}) {
        await prepareCircuitLab(args.reason);
        const read = await waitForWindowFunction('electronicLabReadCircuit', 15000);
        if (!read) throw new Error('电子实验室模块未就绪，无法预览电路');
        const result = await read({ timeoutMs: 20000 });
        if (!result || result.ok === false) throw new Error(result?.message || '电路读取失败');
        const netlist = String(result.netlist || '');
        const layoutInfo = summarizeCircuitLayout(result);
        const preview = buildCircuitAsciiPreview(netlist);
        return ok(`当前电路「${result.title || '未命名'}」${result.running ? '，仿真运行中' : '，仿真已暂停'}。\n布局自检：${layoutInfo.summary}。\n${preview}\n若布局松散/布线混乱，调用 adjust_circuit_layout 一次即可流式移动收紧布局，不要重复 build_circuit。`, args.reason);
    }

    async function resolveCircuitBlock(idOrName) {
        const library = await loadCircuitLibrary();
        const blocks = library.blocks || [];
        const key = String(idOrName ?? '').trim().toLowerCase();
        if (!key) throw new Error('build_circuit block 需要电路块 id（先用 circuit_blocks 查看）');
        let found = blocks.find(block => String(block.id || '').toLowerCase() === key || String(block.name || '').toLowerCase() === key);
        if (!found) {
            found = blocks.find(block => String(block.id || '').toLowerCase().includes(key)
                || String(block.name || '').toLowerCase().includes(key)
                || (block.keywords || []).some(word => String(word || '').toLowerCase() === key));
        }
        if (!found) {
            throw new Error('未找到标准电路块 "' + idOrName + '"，可用 id：' + blocks.map(block => block.id).join(', '));
        }
        return found;
    }

    async function circuitBlocks(args = {}) {
        const library = await loadCircuitLibrary();
        const blocks = library.blocks || [];
        const query = String(args.query ?? args.value ?? args.target ?? '').trim().toLowerCase();
        const tokens = query ? query.split(/[\s,，、/;；|]+/).filter(Boolean) : [];
        const matches = tokens.length ? blocks.filter(block => {
            const haystack = [block.id, block.name, block.description, ...(block.keywords || [])].join(' ').toLowerCase();
            return tokens.some(token => haystack.includes(token));
        }) : blocks;
        const lines = matches.map(block => `- ${block.id} — ${block.name}${block.kind === 'template' ? '（CircuitJS 模板 ' + block.file + '）' : '（结构化）'}：${block.description || ''}`).join('\n');
        return ok(`精选标准电路块${query ? `（匹配 ${tokens.join(' / ')}）` : ''}，共 ${matches.length} 个：\n${lines || '（无匹配）'}\n用 build_circuit 传 block:"<id>" 可直接搭建（如 block:"led_indicator" 或 block:"555_astable"）；也可用 list_circuit_templates/read_circuit_template 查看模板后再修改。`, args.reason);
    }

    let circuitLibraryPromise = null;

    function loadCircuitLibrary() {
        if (!circuitLibraryPromise) {
            circuitLibraryPromise = fetch('./electronic/war/circuitjs1/circuit-library.json', { cache: 'no-store' }).then(response => {
                if (!response.ok) throw new Error('CircuitJS 模板目录加载失败（HTTP ' + response.status + '）');
                return response.json();
            }).catch(error => {
                circuitLibraryPromise = null;
                throw error;
            });
        }
        return circuitLibraryPromise;
    }

    async function listCircuitTemplates(args = {}) {
        const library = await loadCircuitLibrary();
        const query = String(args.query ?? args.value ?? args.keyword ?? args.search ?? args.target ?? '').trim().toLowerCase();
        const category = String(args.category ?? '').trim().toLowerCase();
        let matches = library.templates || [];
        if (category) matches = matches.filter(item => String(item.category || '').toLowerCase().includes(category));
        if (query) {
            const tokens = query.split(/[\s,，、/;；|]+/).filter(Boolean);
            const scored = [];
            matches.forEach((item, order) => {
                const haystack = [item.title, item.file, item.category].join(' ').toLowerCase();
                const score = tokens.filter(token => haystack.includes(token)).length;
                if (score > 0) scored.push({ item, score, order });
            });
            scored.sort((a, b) => (b.score - a.score) || (a.order - b.order));
            matches = scored.map(entry => entry.item);
        }
        if (!query && !category) {
            const categories = (library.categories || []).map(cat => {
                const examples = (cat.templates || []).slice(0, 3).join(', ');
                return `- ${cat.name}（${cat.count} 个，例：${examples}）`;
            }).join('\n');
            return ok(`CircuitJS 内置模板库共 ${library.templateCount} 个电路模板、${library.categoryCount} 个分类：\n${categories}\n\n用 list_circuit_templates 传 query（如 555、opamp、counter、adc、relay、transformer、motor、filter）搜索模板；用 read_circuit_template 传 template 读取完整网表；模板可被 build_circuit format:"circuitjs" 直接导入或改绘。`, args.reason);
        }
        if (!matches.length) {
            return ok(`没有找到匹配「${query || category}」的 CircuitJS 模板。可不带参数查看全部分类，或换关键词搜索。`, args.reason);
        }
        const limit = Math.max(1, Math.min(80, Number(args.limit) || 40));
        const shown = matches.slice(0, limit);
        const lines = shown.map(item => `- ${item.title} [${item.category}] → ${item.file}`).join('\n');
        return ok(`找到 ${matches.length} 个 CircuitJS 模板（显示 ${shown.length} 个）：\n${lines}${matches.length > shown.length ? `\n…还有 ${matches.length - shown.length} 个，可加更具体关键词或 category` : ''}\n用 read_circuit_template 传 template（例如 "${shown[0].file}"）读取完整网表；可直接用 build_circuit format:"circuitjs" 导入，或作为结构/语法/布局参考。`, args.reason);
    }

    async function resolveCircuitTemplate(nameOrTitle) {
        const library = await loadCircuitLibrary();
        let name = String(nameOrTitle ?? '').trim();
        if (!name) throw new Error('需要 template 参数（如 555square.txt 或模板标题）');
        if (!/\.txt$/i.test(name)) name += '.txt';
        if (!/^[A-Za-z0-9._-]+\.txt$/.test(name)) {
            const lower = name.toLowerCase();
            const matches = (library.templates || []).filter(item =>
                item.file.toLowerCase() === lower || String(item.title || '').toLowerCase().includes(lower.replace(/\.txt$/i, ''))
            );
            if (matches.length === 1) name = matches[0].file;
            else if (matches.length > 1) {
                throw new Error('找到多个匹配模板，请用列表中的文件名：' + matches.slice(0, 8).map(item => item.file).join(', '));
            } else {
                throw new Error('未找到模板 "' + name + '"，请先用 list_circuit_templates 搜索');
            }
        }
        const known = (library.templates || []).find(item => item.file === name);
        let response;
        try {
            response = await fetch('./electronic/war/circuitjs1/circuits/' + encodeURIComponent(name), { cache: 'no-store' });
        } catch (error) {
            throw new Error('读取模板失败：' + (error?.message || error));
        }
        if (!response.ok) throw new Error('未找到模板 ' + name + '（HTTP ' + response.status + '），请先用 list_circuit_templates 搜索');
        const text = await response.text();
        return { name, title: known ? known.title : name, category: known ? known.category : '模板', text };
    }

    async function readCircuitTemplate(args = {}) {
        const tpl = await resolveCircuitTemplate(args.template ?? args.file ?? args.name ?? args.value ?? args.target ?? '');
        const lineCount = tpl.text.split(/\r?\n/).filter(line => line.trim()).length;
        const body = tpl.text.length > 4000 ? tpl.text.slice(0, 4000) + '\n…（模板较长，仅展示前 4000 字符；可直接传 template:"' + tpl.name + '" 给 build_circuit 导入完整模板）' : tpl.text;
        return ok(`CircuitJS 模板「${tpl.title}」［${tpl.category}］（${tpl.name}，${lineCount} 行）：\n\`\`\`circuitjs\n${body}\n\`\`\`\n可原样用 build_circuit（format:"circuitjs"，netlist 或 value 传入；也可直接传 template:"${tpl.name}"）导入，保留其元件、参数和布线；也可以基于它改参数或增减元件。`, args.reason);
    }

    async function circuitComponents(args = {}) {
        const library = await loadCircuitLibrary();
        const query = String(args.query ?? args.value ?? args.target ?? '').trim().toLowerCase();
        const tokens = query ? query.split(/[\s,，、/;；|]+/).filter(Boolean) : [];
        let elements = library.elements || [];
        if (tokens.length) {
            elements = elements.filter(item => {
                const haystack = [item.tag, item.label || '', item.example?.line || ''].join(' ').toLowerCase();
                return tokens.some(token => haystack.includes(token));
            });
        } else {
            elements = elements.slice(0, 70);
        }
        const shown = elements.slice(0, 80);
        const lines = shown.map(item => `- ${item.tag}${item.label ? `（${item.label}）` : ''} ×${item.count}：例 ${item.example.line}（${item.example.file}）`).join('\n');
        let templateMatches = [];
        if (tokens.length) {
            templateMatches = (library.templates || []).filter(item => {
                const haystack = [item.title, item.file, item.category].join(' ').toLowerCase();
                return tokens.some(token => haystack.includes(token));
            }).slice(0, 12);
        }
        const templateLines = templateMatches.map(item => `- ${item.title} [${item.category}] → ${item.file}`).join('\n');
        return ok(`结构化 build_circuit 支持类型：${(library.structuredTypes || []).join(', ')}。\nCircuitJS 原始网表元件标签（从 ${library.templateCount} 个内置模板统计，共 ${(library.elements || []).length} 个标签）${query ? `，按关键词 ${tokens.join(' / ')} 匹配` : ''}：\n${lines || '（无匹配标签）'}${templateLines ? `\n\n相关 CircuitJS 模板（可直接 read_circuit_template 查看或 build_circuit template 导入）：\n${templateLines}` : ''}\n原始网表可使用 CircuitJS 的全部元件/芯片/子电路标签；查看具体芯片接法请用 list_circuit_templates 搜索并 read_circuit_template，然后用 build_circuit format:"circuitjs" 或 template 导入。`, args.reason);
    }

    async function runCircuit(args = {}) {
        await prepareCircuitLab(args.reason);
        const run = await waitForWindowFunction('electronicLabRunCircuit', 15000);
        if (!run) throw new Error('电子实验室模块未就绪，无法运行仿真');
        const result = await run({ timeoutMs: 20000 });
        if (!result || result.ok === false) throw new Error(result?.message || '仿真启动失败');
        return ok('电路仿真已运行。', args.reason);
    }

    async function stopCircuit(args = {}) {
        await prepareCircuitLab(args.reason);
        const stop = await waitForWindowFunction('electronicLabStopCircuit', 15000);
        if (!stop) throw new Error('电子实验室模块未就绪，无法暂停仿真');
        const result = await stop({ timeoutMs: 20000 });
        if (!result || result.ok === false) throw new Error(result?.message || '仿真暂停失败');
        return ok('电路仿真已暂停。', args.reason);
    }

    function resolveActionTarget(args, action) {
        if (!args || typeof args !== 'object') return '';
        // 世界生成 / PCB 编码没有元素目标，别让 prompt 或代码被当成 CSS 选择器去 normalize
        if (action === 'generate_world' || action === 'write_world_code' || action === 'read_world_code' || action === 'run_world_code' || action === 'world_status' || action === 'world_reference' || action === 'edit_pcb_code' || action === 'read_pcb_code'
            || action === 'build_circuit' || action === 'adjust_circuit_layout' || action === 'read_circuit' || action === 'run_circuit' || action === 'stop_circuit' || action === 'circuit_preview'
            || action === 'circuit_blocks' || action === 'list_circuit_templates' || action === 'read_circuit_template' || action === 'circuit_components'
            || action === 'write_industrial_code' || action === 'read_industrial_code' || action === 'run_industrial_code'
            || action === 'industrial_status' || action === 'industrial_reference') return '';
        const direct = args.target ?? args.selector ?? args.element ?? args.id ?? args.name;
        if (action === 'open_logic_puzzle') return args.puzzle ?? args.logic_puzzle ?? args.logicPuzzle ?? args.puzzle_target ?? args.puzzleTarget ?? direct ?? '';
        if (action === 'open_space_puzzle') {
            return args.puzzle ?? args.space_puzzle ?? args.spacePuzzle ?? args.space_puzzle_target ?? args.spacePuzzleTarget ?? args.puzzle_target ?? args.puzzleTarget ?? args.puzzle_id ?? args.puzzleId ?? direct ?? '';
        }
        if (direct) return direct;
        if (action === 'navigate_section') return args.section ?? args.page ?? args.module ?? '';
        if (action === 'switch_submodule') return args.tab ?? args.submodule ?? args.cipher_tab ?? args.cipherTab ?? '';
        if (action === 'switch_contact_submodule') return args.tab ?? args.submodule ?? args.contact_tab ?? args.contactTab ?? '';
        if (action === 'set_value') return args.field ?? args.input_target ?? args.inputTarget ?? args.input_name ?? args.inputName ?? '#mainInput';
        if (action === 'click') return args.button ?? args.label ?? '';
        return '';
    }

    function normalizeUiActionName(action) {
        const raw = String(action || '').trim();
        const aliases = {
            open_section: 'navigate_section',
            go_to_section: 'navigate_section',
            goto_section: 'navigate_section',
            switch_section: 'navigate_section',
            switch_cipher_tab: 'switch_submodule',
            switch_tab: 'switch_submodule',
            switch_cipher_submodule: 'switch_submodule',
            open_cipher_tab: 'switch_submodule',
            switch_contact_tab: 'switch_contact_submodule',
            switch_contact_submodule: 'switch_contact_submodule',
            open_contact_tab: 'switch_contact_submodule',
            open_contact_submodule: 'switch_contact_submodule',
            contact_submodule: 'switch_contact_submodule',
            open_logic: 'open_logic_puzzle',
            open_logic_puzzle: 'open_logic_puzzle',
            select_logic_puzzle: 'open_logic_puzzle',
            switch_logic_puzzle: 'open_logic_puzzle',
            logic_puzzle: 'open_logic_puzzle',
            open_space: 'open_space_puzzle',
            open_space_puzzle: 'open_space_puzzle',
            select_space_puzzle: 'open_space_puzzle',
            switch_space_puzzle: 'open_space_puzzle',
            space_puzzle: 'open_space_puzzle',
            fill_input: 'set_value',
            fill: 'set_value',
            input_text: 'set_value',
            type_text: 'set_value',
            set_input: 'set_value',
            click_element: 'click',
            press_button: 'click',
            find: 'search',
            generate_world: 'generate_world',
            create_world: 'generate_world',
            make_world: 'generate_world',
            world_generate: 'generate_world',
            world_model_generate: 'generate_world',
            generate_scene: 'generate_world',
            create_scene: 'generate_world',
            text_to_world: 'generate_world',
            image_to_world: 'generate_world',
            edit_pcb_code: 'edit_pcb_code',
            write_pcb_code: 'edit_pcb_code',
            set_pcb_code: 'edit_pcb_code',
            update_pcb_code: 'edit_pcb_code',
            generate_pcb_code: 'edit_pcb_code',
            write_pcb_tsx: 'edit_pcb_code',
            edit_pcb_tsx: 'edit_pcb_code',
            write_tsx: 'edit_pcb_code',
            edit_tsx: 'edit_pcb_code',
            read_pcb_code: 'read_pcb_code',
            get_pcb_code: 'read_pcb_code',
            show_pcb_code: 'read_pcb_code',
            read_pcb_tsx: 'read_pcb_code',
            get_pcb_tsx: 'read_pcb_code',
            build_circuit: 'build_circuit',
            adjust_circuit_layout: 'adjust_circuit_layout',
            layout_circuit: 'adjust_circuit_layout',
            adjust_layout: 'adjust_circuit_layout',
            compact_layout: 'adjust_circuit_layout',
            auto_layout_circuit: 'adjust_circuit_layout',
            create_circuit: 'build_circuit',
            make_circuit: 'build_circuit',
            generate_circuit: 'build_circuit',
            draw_circuit: 'build_circuit',
            design_circuit: 'build_circuit',
            edit_circuit: 'build_circuit',
            write_circuit: 'build_circuit',
            set_circuit: 'build_circuit',
            simulate_circuit: 'build_circuit',
            circuit_build: 'build_circuit',
            read_circuit: 'read_circuit',
            get_circuit: 'read_circuit',
            show_circuit: 'read_circuit',
            export_circuit: 'read_circuit',
            get_circuit_code: 'read_circuit',
            run_circuit: 'run_circuit',
            start_circuit: 'run_circuit',
            resume_circuit: 'run_circuit',
            stop_circuit: 'stop_circuit',
            pause_circuit: 'stop_circuit',
            circuit_preview: 'circuit_preview',
            preview_circuit: 'circuit_preview',
            circuit_blocks: 'circuit_blocks',
            list_circuit_blocks: 'circuit_blocks',
            standard_circuit_blocks: 'circuit_blocks',
            circuit_modules: 'circuit_blocks',
            circuit_map: 'circuit_preview',
            circuit_layout_preview: 'circuit_preview',
            layout_preview: 'circuit_preview',
            list_circuit_templates: 'list_circuit_templates',
            search_circuit_templates: 'list_circuit_templates',
            circuit_templates: 'list_circuit_templates',
            find_circuit_templates: 'list_circuit_templates',
            list_templates: 'list_circuit_templates',
            read_circuit_template: 'read_circuit_template',
            get_circuit_template: 'read_circuit_template',
            circuit_template: 'read_circuit_template',
            show_circuit_template: 'read_circuit_template',
            circuit_components: 'circuit_components',
            list_circuit_components: 'circuit_components',
            circuit_component_help: 'circuit_components',
            circuit_component_reference: 'circuit_components',
            circuit_elements: 'circuit_components',
            write_world_code: 'write_world_code',
            write_aframe_code: 'write_world_code',
            write_aframe: 'write_world_code',
            set_world_code: 'write_world_code',
            edit_world_code: 'write_world_code',
            update_world_code: 'write_world_code',
            apply_world: 'write_world_code',
            apply_aframe: 'write_world_code',
            aframe_world: 'write_world_code',
            world_code: 'write_world_code',
            read_world_code: 'read_world_code',
            get_world_code: 'read_world_code',
            show_world_code: 'read_world_code',
            read_aframe_code: 'read_world_code',
            get_aframe_code: 'read_world_code',
            run_world_code: 'run_world_code',
            rerun_world_code: 'run_world_code',
            rerun_aframe_code: 'run_world_code',
            world_status: 'world_status',
            aframe_status: 'world_status',
            world_reference: 'world_reference',
            aframe_reference: 'world_reference',
            world_guide: 'world_reference',
            aframe_guide: 'world_reference',
            write_industrial_code: 'write_industrial_code',
            write_threejs_code: 'write_industrial_code',
            write_three_code: 'write_industrial_code',
            write_three_live_code: 'write_industrial_code',
            threejs_model: 'write_industrial_code',
            three_model: 'write_industrial_code',
            write_cascade_code: 'write_industrial_code',
            set_cascade_code: 'write_industrial_code',
            edit_cascade_code: 'write_industrial_code',
            generate_industrial_code: 'write_industrial_code',
            industrial_model: 'write_industrial_code',
            model_industrial: 'write_industrial_code',
            cascade_model: 'write_industrial_code',
            read_industrial_code: 'read_industrial_code',
            read_threejs_code: 'read_industrial_code',
            read_three_code: 'read_industrial_code',
            read_cascade_code: 'read_industrial_code',
            get_cascade_code: 'read_industrial_code',
            show_cascade_code: 'read_industrial_code',
            run_industrial_code: 'run_industrial_code',
            execute_industrial_code: 'run_industrial_code',
            run_threejs_code: 'run_industrial_code',
            rerun_threejs_code: 'run_industrial_code',
            run_cascade_code: 'run_industrial_code',
            evaluate_cascade_code: 'run_industrial_code',
            run_modeling_code: 'run_industrial_code',
            industrial_status: 'industrial_status',
            threejs_status: 'industrial_status',
            three_status: 'industrial_status',
            cascade_status: 'industrial_status',
            modeling_status: 'industrial_status',
            industrial_reference: 'industrial_reference',
            threejs_reference: 'industrial_reference',
            three_reference: 'industrial_reference',
            three_live_reference: 'industrial_reference',
            cascade_reference: 'industrial_reference',
            cascade_docs: 'industrial_reference',
            industrial_api: 'industrial_reference'
        };
        return aliases[raw] || aliases[raw.toLowerCase()] || raw;
    }

    function normalizeTarget(target) {
        const aliases = {
            '加密实验室': 'jiamishiyanshi',
            '密码': 'jiamishiyanshi',
            '电子实验室': 'electroniclab',
            '电路': 'electroniclab',
            '建模实验室': 'jianmoshiyanshi',
            '建模': 'jianmoshiyanshi',
            '工作流': 'workflow',
            '知识图谱': 'zhishitupu',
            '大模型': 'damoxing',
            'Skill/MCP实验室': 'mcpskilllab',
            'Skill / MCP 实验室': 'mcpskilllab',
            'MCP实验室': 'mcpskilllab',
            'Skill实验室': 'mcpskilllab',
            '技能实验室': 'mcpskilllab',
            '插件实验室': 'mcpskilllab',
            '插件': 'mcpskilllab',
            '联系我们': 'yijianfankui',
            '反馈': 'yijianfankui',
            '经典区': 'mimaqu',
            '现代区': 'xiandaiqu',
            '逻辑区': 'luojimiti',
            '词汇区': 'cihuiqu',
            '预留区': 'yuliu',
            '预留': 'yuliu',
                        'mainInput': '#mainInput',
            'main_input': '#mainInput',
            'main-input': '#mainInput',
            'main input': '#mainInput',
            '主输入': '#mainInput',
            '主输入框': '#mainInput'
        };
        Object.assign(aliases, {
            '加密实验室': 'jiamishiyanshi',
            '密码': 'jiamishiyanshi',
            '电子实验室': 'electroniclab',
            '电路': 'electroniclab',
            '建模实验室': 'jianmoshiyanshi',
            '建模': 'jianmoshiyanshi',
            '世界模型': 'jianmoshiyanshi',
            '世界模型实验室': 'jianmoshiyanshi',
            '世界生成': 'jianmoshiyanshi',
            'marble': 'jianmoshiyanshi',
            'Marble': 'jianmoshiyanshi',
            '工作流': 'workflow',
            '知识图谱': 'zhishitupu',
            '大模型': 'damoxing',
            '模型': 'damoxing',
            'Skill/MCP实验室': 'mcpskilllab',
            'Skill / MCP 实验室': 'mcpskilllab',
            'MCP实验室': 'mcpskilllab',
            'Skill实验室': 'mcpskilllab',
            '技能实验室': 'mcpskilllab',
            '插件实验室': 'mcpskilllab',
            '插件': 'mcpskilllab',
            '反馈': 'yijianfankui',
            '联系我们': 'yijianfankui',
            '经典区': 'mimaqu',
            '经典': 'mimaqu',
            '现代区': 'xiandaiqu',
            '现代': 'xiandaiqu',
            '逻辑谜题': 'luojimiti',
            '逻辑区': 'luojimiti',
            '词汇区': 'cihuiqu',
            '词汇': 'cihuiqu',
                        '预留': 'yuliu',
            space: 'yuliu',
            Space: 'yuliu',
            spacepuzzle: 'yuliu',
            'space puzzle': 'yuliu',
            '主输入框': '#mainInput',
            '主输入': '#mainInput',
            '输入框': '#mainInput',
            '输入': '#mainInput',
            'main_input': '#mainInput',
            'main-input': '#mainInput',
            'main input': '#mainInput',
            'search': '#cardSearch',
            '搜索框': '#cardSearch',
            '逻辑': 'luojimiti',
            'logic': 'luojimiti',
            'logic area': 'luojimiti',
            'sudoku': '数独',
            'Sudoku': '数独'
        });
        aliases.Agent = 'damoxing';
        aliases.agent = 'damoxing';
        aliases['Agent模块'] = 'damoxing';
        aliases['agent模块'] = 'damoxing';
        aliases.jianmoshiyanshi = 'jianmoshiyanshi';
        aliases['建模模块'] = 'jianmoshiyanshi';
        aliases['建模实验室模块'] = 'jianmoshiyanshi';
        aliases['modeling lab'] = 'jianmoshiyanshi';
        aliases['modeling laboratory'] = 'jianmoshiyanshi';
        aliases['世界模型'] = 'jianmoshiyanshi';
        aliases['世界模型实验室'] = 'jianmoshiyanshi';
        aliases['世界生成'] = 'jianmoshiyanshi';
        aliases['marble'] = 'jianmoshiyanshi';
        aliases['Marble'] = 'jianmoshiyanshi';
        aliases['API中转站'] = 'apizhongzhuanzhan';
        aliases['api中转站'] = 'apizhongzhuanzhan';
        aliases['中转站'] = 'apizhongzhuanzhan';
        aliases['API Router'] = 'apizhongzhuanzhan';
        aliases['api router'] = 'apizhongzhuanzhan';
        aliases.mcpskilllab = 'mcpskilllab';
        aliases['skill/mcp'] = 'mcpskilllab';
        aliases['skill mcp'] = 'mcpskilllab';
        aliases['mcp lab'] = 'mcpskilllab';
        aliases['skill lab'] = 'mcpskilllab';
        return aliases[target] || target;
    }

    function navigateSection(target, reason) {
        const item = document.querySelector(`.menu-item[data-target="${cssEscape(target)}"]`);
        if (!item) throw new Error(`section not found: ${target}`);
        item.click();
        return ok(`已打开 ${item.textContent.trim() || target}`, reason);
    }

    function switchSubmodule(target, reason) {
        ensureCipherLabVisible();
        const btn = document.querySelector(`.submodule-btn[data-target="${cssEscape(target)}"]`);
        if (!btn) throw new Error(`submodule not found: ${target}`);
        btn.click();
        return ok(`已切换到 ${btn.textContent.trim() || target}`, reason);
    }

    function switchContactSubmodule(target, reason) {
        const contactTarget = normalizeContactSubmoduleTarget(target);
        navigateSection('yijianfankui');
        const btn = document.querySelector(`.contact-submodule-btn[data-target="${cssEscape(contactTarget)}"]`);
        if (!btn) throw new Error(`contact submodule not found: ${target}`);
        btn.click();
        syncContactSubmoduleState(contactTarget, btn);
        return ok(`已打开 联系我们 / ${btn.textContent.trim() || contactTarget}`, reason);
    }

    function syncContactSubmoduleState(target, btn) {
        const submodules = Array.from(document.querySelectorAll('#yijianfankui-content .lianxiwomen-submodule'));
        const active = document.getElementById(target);
        if (!active || !submodules.includes(active)) return;

        document.querySelectorAll('#yijianfankui-content .contact-submodule-btn').forEach(item => {
            item.classList.toggle('active', item === btn);
        });
        submodules.forEach(item => item.classList.toggle('active', item === active));

        const wrapper = active.closest('.cipher-swiper-wrapper');
        const container = active.closest('.cipher-swiper-container');
        if (wrapper && container) {
            const index = submodules.indexOf(active);
            wrapper.style.transform = `translateX(${-index * container.offsetWidth}px)`;
            container.style.height = `${active.scrollHeight}px`;
        }
    }

    function openLogicPuzzle(target, reason) {
        const puzzleTarget = normalizeLogicPuzzleTarget(target);
        ensureCipherLabVisible();

        const logicSection = document.querySelector('.submodule-btn[data-target="luojimiti"]');
        if (logicSection && !document.getElementById('luojimiti')?.classList.contains('active')) {
            logicSection.click();
        }

        const btn = findLogicPuzzleButton(puzzleTarget);
        if (!btn) throw new Error(`logic puzzle not found: ${target}`);
        btn.click();
        return ok(`已打开逻辑谜题 ${btn.textContent.trim() || puzzleTarget}`, reason);
    }

    function openSpacePuzzle(target, reason) {
        const puzzleTarget = normalizeSpacePuzzleTarget(target);
        ensureCipherLabVisible();

        const spaceSection = document.querySelector('.submodule-btn[data-target="yuliu"]');
        if (spaceSection && !document.getElementById('yuliu')?.classList.contains('active')) {
            spaceSection.click();
        }

        ensureSpacePuzzleInitialized();

        if (typeof window.openSpacePuzzle === 'function' && isKnownSpacePuzzleTarget(puzzleTarget)) {
            window.openSpacePuzzle(puzzleTarget);
            return ok(`已打开空间类 ${getSpacePuzzleLabel(puzzleTarget)}`, reason);
        }

        const btn = findSpacePuzzleButton(puzzleTarget);
        if (!btn) throw new Error(`space puzzle not found: ${target}`);
        btn.click();
        return ok(`已打开空间类 ${btn.textContent.trim() || puzzleTarget}`, reason);
    }

    function ensureCipherLabVisible() {
        if (getCurrentSection() === 'jiamishiyanshi') return;
        const item = document.querySelector('.menu-item[data-target="jiamishiyanshi"]');
        if (item) item.click();
    }

    function ensureSpacePuzzleInitialized() {
        const container = document.getElementById('spacepuzzle');
        if (container && !document.getElementById('space-list-container') && typeof window.initSpacePuzzle === 'function') {
            window.initSpacePuzzle();
        }
    }

    function findLogicPuzzleButton(target) {
        const raw = String(target || '').trim();
        const normalized = normalizeText(raw);
        if (!normalized) return null;
        const buttons = Array.from(document.querySelectorAll('.logic-btn')).filter(isVisible);
        return buttons.find(btn => normalizeText(btn.dataset?.target) === normalized) ||
            buttons.find(btn => normalizeText(btn.dataset?.workspace) === normalized) ||
            buttons.find(btn => normalizeText(btn.textContent) === normalized) ||
            buttons.find(btn => normalizeText(btn.dataset?.target).includes(normalized)) ||
            buttons.find(btn => normalizeText(btn.textContent).includes(normalized)) ||
            null;
    }

    function normalizeLogicPuzzleTarget(target) {
        const raw = String(target || '').trim();
        const aliases = {
            '数独': 'sudoku',
            sudoku: 'sudoku',
            '数独题': 'sudoku',
            nonogram: 'nonogram',
            '数织': 'nonogram',
            '绘图方块': 'nonogram',
            kakuro: 'kakuro',
            '数和': 'kakuro',
            hashi: 'hashi',
            '桥梁': 'hashi',
            hitori: 'hitori',
            nurikabe: 'nurikabe',
            slitherlink: 'slitherlink',
            akari: 'akari',
            '美术馆': 'akari'
        };
        return aliases[raw] || aliases[raw.toLowerCase()] || raw;
    }

    function normalizeContactSubmoduleTarget(target) {
        const raw = String(target || '').trim();
        const normalized = normalizeText(raw);
        const found = getContactSubmoduleAliases().find(item =>
            item.names.some(name => normalizeText(name) === normalized)
        );
        return found ? found.target : raw;
    }

    function getContactSubmoduleAliases() {
        return [
            {
                target: 'guanyuzuozhe',
                names: ['guanyuzuozhe', '关于作者', '作者', 'about author', 'about']
            },
            {
                target: 'zuozhecaifang',
                names: ['zuozhecaifang', '技术答疑', '采访', 'interview']
            },
            {
                target: 'yijianfankui',
                names: ['yijianfankui', '意见反馈', '一键反馈', '反馈', 'feedback']
            },
            {
                target: 'kaifarizhi',
                names: ['kaifarizhi', '开发日志', '日志', '更新日志', 'changelog', 'devlog']
            }
        ];
    }

    function findSpacePuzzleButton(target) {
        const raw = String(target || '').trim();
        const normalized = normalizeText(raw);
        if (!normalized) return null;

        const root = document.getElementById('spacepuzzle') || document;
        const buttons = Array.from(root.querySelectorAll('.logic-btn, button')).filter(isVisible);
        return buttons.find(btn => normalizeSpacePuzzleTarget(readSpacePuzzleButtonTarget(btn)) === raw) ||
            buttons.find(btn => normalizeSpacePuzzleTarget(btn.textContent) === raw) ||
            buttons.find(btn => normalizeText(readSpacePuzzleButtonTarget(btn)) === normalized) ||
            buttons.find(btn => normalizeText(btn.textContent) === normalized) ||
            buttons.find(btn => normalizeText(btn.textContent).includes(normalized)) ||
            null;
    }

    function readSpacePuzzleButtonTarget(btn) {
        const dataTarget = btn.dataset?.target || btn.dataset?.workspace;
        if (dataTarget) return dataTarget;
        const onclick = btn.getAttribute?.('onclick') || '';
        const match = onclick.match(/openSpacePuzzle\(['"]([^'"]+)['"]\)/);
        return match ? match[1] : '';
    }

    function normalizeSpacePuzzleTarget(target) {
        const raw = String(target || '').trim();
        const normalized = normalizeSpacePuzzleAliasText(raw);
        const found = getSpacePuzzleAliases().find(item =>
            item.names.some(name => normalizeSpacePuzzleAliasText(name) === normalized)
        );
        return found ? found.target : raw;
    }

    function findSpacePuzzleTargetInText(text) {
        const normalized = normalizeSpacePuzzleAliasText(text);
        const found = getSpacePuzzleAliases().find(item =>
            item.names.some(name => normalized.includes(normalizeSpacePuzzleAliasText(name)))
        );
        return found ? found.target : '';
    }

    function normalizeSpacePuzzleAliasText(value) {
        return normalizeText(value).replace(/['’]/g, '');
    }

    function getSpacePuzzleAliases() {
        return [
            {
                target: 'standard-cube',
                names: ['standard-cube', 'standard cube', 'standardcube', 'rubikscube', 'rubiks cube', 'rubik cube', '标准三维魔方', '标准魔方', '三阶魔方']
            },
            {
                target: 'skewbmofang',
                names: ['skewbmofang', 'skewb', 'skewb魔方', '斜转魔方', '斜轉魔方']
            },
            {
                target: 'jinzitamofang',
                names: ['jinzitamofang', 'pyraminx', 'pyramid cube', '金字塔魔方']
            },
            {
                target: 'rubiksclock',
                names: ['rubiksclock', "rubik's clock", 'rubiks clock', 'rubik clock', '魔表']
            },
            {
                target: 'squreonemofang',
                names: ['squreonemofang', 'square-1', 'square1', 'square one', 'square-1魔方']
            },
            {
                target: 'number-huarong',
                names: ['number-huarong', 'number huarong', '数字华容道', '华容道']
            },
            {
                target: 'qiqiaoban',
                names: ['qiqiaoban', '七巧板', 'tangram']
            },
            {
                target: 'pentomino',
                names: ['pentomino', '五连方', '五连块']
            }
        ];
    }

    function isKnownSpacePuzzleTarget(target) {
        if (target === 'standard-cube') return true;
        return Array.isArray(window.spacePuzzleModules) &&
            window.spacePuzzleModules.some(module => module && module.id === target);
    }

    function getSpacePuzzleLabel(target) {
        const labels = {
            'standard-cube': '标准三维魔方',
            skewbmofang: 'Skewb 魔方',
            jinzitamofang: '金字塔魔方',
            rubiksclock: "Rubik's Clock",
            squreonemofang: 'Square-1 魔方',
            'number-huarong': '数字华容道',
            qiqiaoban: '七巧板',
            pentomino: 'Pentomino 五连方'
        };
        return labels[target] || target;
    }

    function setValue(target, value, append, reason) {
        const el = findElement(target || '#mainInput');
        if (!el) throw new Error(`element not found: ${target}`);

        if ('value' in el) {
            el.value = append ? el.value + value : value;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (el.isContentEditable) {
            el.textContent = append ? el.textContent + value : value;
            el.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
            throw new Error(`element is not editable: ${target}`);
        }

        el.focus?.();
        return ok(`已填写 ${describeElement(el)}`, reason);
    }

    function clickElement(target, reason) {
        const el = findElement(target);
        if (!el) throw new Error(`element not found: ${target}`);
        el.click();
        return ok(`已点击 ${describeElement(el)}`, reason);
    }

    function searchCards(query, reason) {
        const globalSearch = document.getElementById('cardSearch');
        if (globalSearch) {
            globalSearch.value = query;
            globalSearch.dispatchEvent(new Event('input', { bubbles: true }));
        }

        const activeQuickSearch = document.querySelector('.submodule.active .quick-nav-input');
        if (activeQuickSearch) {
            activeQuickSearch.value = query;
            activeQuickSearch.dispatchEvent(new Event('input', { bubbles: true }));
        }

        return ok(query ? `已搜索 "${query}"` : '已清空搜索', reason);
    }

    function highlightElement(target, reason) {
        const el = findElement(target);
        if (!el) throw new Error(`element not found: ${target}`);
        el.classList.add('agent-ui-highlight');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => el.classList.remove('agent-ui-highlight'), 2600);
        return ok(`已高亮 ${describeElement(el)}`, reason);
    }

    function scrollToElement(target, reason) {
        const el = findElement(target);
        if (!el) throw new Error(`element not found: ${target}`);
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return ok(`已滚动到 ${describeElement(el)}`, reason);
    }

    function focusElement(target, reason) {
        const el = findElement(target || getActiveEditableSelector());
        if (!el) throw new Error(`element not found: ${target}`);
        el.focus?.({ preventScroll: false });
        el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        return ok(`Focused ${describeElement(el)}`, reason);
    }

    function selectOption(target, value, reason) {
        const el = findElement(target);
        if (!el) throw new Error(`element not found: ${target}`);
        if (el.tagName !== 'SELECT') throw new Error(`element is not a select: ${target}`);

        const wanted = normalizeText(value);
        const option = Array.from(el.options).find(opt => {
            const text = normalizeText(opt.textContent);
            return normalizeText(opt.value) === wanted || text === wanted || text.includes(wanted);
        });
        if (!option) throw new Error(`option not found: ${value}`);

        el.value = option.value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return ok(`Selected ${option.textContent.trim() || option.value} in ${describeElement(el)}`, reason);
    }

    function pressKey(target, key, reason) {
        const el = findElement(target) || document.activeElement || document.body;
        const normalizedKey = String(key || '').trim();
        if (!normalizedKey) throw new Error('missing key');

        if (normalizedKey.toLowerCase() === 'tab') {
            focusNextElement(el, false);
            return ok('Pressed Tab', reason);
        }
        if (normalizedKey.toLowerCase() === 'shift+tab') {
            focusNextElement(el, true);
            return ok('Pressed Shift+Tab', reason);
        }

        el.focus?.();
        const eventInit = { key: normalizedKey, code: normalizedKey, bubbles: true, cancelable: true };
        el.dispatchEvent(new KeyboardEvent('keydown', eventInit));
        el.dispatchEvent(new KeyboardEvent('keyup', eventInit));

        if (normalizedKey.toLowerCase() === 'enter' && typeof el.click === 'function' && isClickable(el)) {
            el.click();
        }
        return ok(`Pressed ${normalizedKey} on ${describeElement(el)}`, reason);
    }

    function snapshotPage(reason) {
        const activeSection = getActiveSectionElement() || document.querySelector('.container1') || document.body;
        const candidates = getInteractiveCandidates(activeSection)
            .slice(0, 28)
            .map((el, index) => `${index + 1}. ${describeElement(el)} ${summarizeElement(el)}`.trim());
        const message = [
            `Page snapshot: section=${getCurrentSection()}, url=${location.href}`,
            candidates.length ? 'Interactive targets:' : 'No visible interactive targets found.',
            ...candidates
        ].join('\n');
        return ok(message, reason);
    }

    async function executeUiBatch(steps, reason) {
        if (!Array.isArray(steps) || steps.length === 0) throw new Error('batch requires non-empty steps');
        const results = [];
        for (const step of steps.slice(0, 12)) {
            const result = await executeUiAction(step);
            results.push(result.message);
        }
        return ok(`Batch completed:\n${results.join('\n')}`, reason);
    }

    function findElement(target) {
        const raw = String(target || '').trim();
        if (!raw) return null;
        if (raw === 'active' || raw === ':focus') return document.activeElement;

        if (raw.startsWith('#') || raw.startsWith('.') || raw.startsWith('[') || /^[a-z][\w-]*(?:[.#\[]|$)/i.test(raw)) {
            try {
                const direct = querySelectorPreferActive(raw);
                if (direct) return direct;
            } catch {
                // Continue with semantic lookup.
            }
        }

        const byId = querySelectorPreferActive(`#${cssEscape(raw)}`) || document.getElementById(raw);
        if (byId) return byId;

        const normalized = normalizeText(raw);
        const candidates = getInteractiveCandidates(document);
        const exact = candidates.find(el => candidateTexts(el).some(text => normalizeText(text) === normalized));
        if (exact) return exact;

        return candidates.find(el => candidateTexts(el).some(text => normalizeText(text).includes(normalized))) || null;
    }

    function querySelectorPreferActive(selector) {
        const matches = Array.from(document.querySelectorAll(selector));
        if (!matches.length) return null;
        return matches.find(isInActiveUiContext) ||
            matches.find(isVisible) ||
            matches[0];
    }

    function isInActiveUiContext(el) {
        if (!isVisible(el)) return false;
        const submodule = el.closest?.('.submodule, .lianxiwomen-submodule');
        if (submodule && !submodule.classList.contains('active')) return false;
        const section = el.closest?.('.content-section');
        if (section) {
            const style = getComputedStyle(section);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
        }
        return true;
    }

    function ok(message, reason, meta = {}) {
        return Object.assign({
            success: true,
            message: reason ? `${message}：${reason}` : message
        }, meta || {});
    }

    function describeElement(el) {
        if (el.id) return `#${el.id}`;
        const label = el.textContent?.trim();
        if (label) return label.slice(0, 24);
        return el.tagName.toLowerCase();
    }

    function summarizeElement(el) {
        const bits = [];
        const dataTarget = el.getAttribute?.('data-target');
        const aria = el.getAttribute?.('aria-label');
        const placeholder = el.getAttribute?.('placeholder');
        const text = visibleText(el);
        if (dataTarget) bits.push(`target=${dataTarget}`);
        if (aria) bits.push(`aria=${aria}`);
        if (placeholder) bits.push(`placeholder=${placeholder}`);
        if ('value' in el && el.value) bits.push(`value=${String(el.value).slice(0, 32)}`);
        if (text) bits.push(`text=${text.slice(0, 48)}`);
        return bits.length ? `(${bits.join(', ')})` : '';
    }

    function visibleText(el) {
        return String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function candidateTexts(el) {
        return [
            el.id,
            el.name,
            el.getAttribute?.('data-target'),
            el.getAttribute?.('aria-label'),
            el.getAttribute?.('title'),
            el.getAttribute?.('placeholder'),
            el.value,
            visibleText(el)
        ].filter(Boolean);
    }

    function getInteractiveCandidates(root) {
        const selector = [
            'button',
            'a[href]',
            'input',
            'textarea',
            'select',
            '[role="button"]',
            '[role="tab"]',
            '[contenteditable="true"]',
            '.card',
            '.menu-item',
            '.submodule-btn',
            '.quick-nav-input'
        ].join(',');
        return Array.from((root || document).querySelectorAll(selector)).filter(isVisible);
    }

    function getActiveEditableSelector() {
        const active = document.activeElement;
        if (active && (isEditable(active) || active.isContentEditable)) return 'active';
        return '#mainInput';
    }

    function getActiveSectionElement() {
        return Array.from(document.querySelectorAll('.content-section')).find(section => {
            const style = getComputedStyle(section);
            return style.display !== 'none' && style.visibility !== 'hidden';
        }) || null;
    }

    function getCurrentSection() {
        const active = getActiveSectionElement();
        if (active?.id?.endsWith('-content')) return active.id.replace(/-content$/, '');
        return location.hash.replace('#', '') || 'unknown';
    }

    function isEditable(el) {
        return el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
    }

    function isClickable(el) {
        return el && (el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute?.('role') === 'button');
    }

    function isVisible(el) {
        if (!el || !el.getBoundingClientRect) return false;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    }

    function normalizeText(value) {
        return String(value || '').toLowerCase().replace(/\s+/g, '').trim();
    }

    function focusNextElement(current, reverse) {
        const focusables = getInteractiveCandidates(document).filter(el => {
            if (el.disabled || el.getAttribute?.('aria-hidden') === 'true') return false;
            return typeof el.focus === 'function';
        });
        if (!focusables.length) return;
        const index = Math.max(0, focusables.indexOf(current));
        const nextIndex = reverse
            ? (index - 1 + focusables.length) % focusables.length
            : (index + 1) % focusables.length;
        focusables[nextIndex].focus();
    }

    function cssEscape(value) {
        if (window.CSS?.escape) return CSS.escape(value);
        return String(value).replace(/["\\]/g, '\\$&');
    }

    window.openAgentMasterWithPrompt = function (prompt, options = {}) {
        const text = String(prompt || '').trim();
        if (!text) return;
        pendingKnowledgeGraphContext = options?.knowledgeGraphContext || null;
        restoreAgent();
        activateChat({ showSuggestions: false });
        textarea.value = text;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        send();
    };

    function createAgentOrb() {
        const button = document.createElement('button');
        button.id = 'agent-orb';
        button.type = 'button';
        button.setAttribute('aria-label', '展开助手；长按切换模块');
        button.innerHTML = '<span class="agent-orb-label" aria-hidden="true">Agent</span>';
        chatWindow.parentElement.appendChild(button);
        button.addEventListener('click', () => {
            if (didDragOrb) {
                didDragOrb = false;
                return;
            }
            if (orbEdge) {
                restoreOrbFromEdge();
                return;
            }
            restoreAgent();
        });
        createOrbRadialMenu();
        enableOrbDrag(button);
        return button;
    }

    function dockAgent(options = {}) {
        if (isDocked || dockTimer) return;
        const immediate = Boolean(options.immediate);
        wasChatActiveBeforeDock = options.preserveChat === false ? false : isChatActive;
        deactivateChat(true);
        const finishDock = () => {
            dockTimer = null;
            isDocked = true;
            orb.parentElement.classList.remove('agent-docking');
            orb.parentElement.classList.add('agent-docked');
            applyOrbPosition();
        };
        if (immediate) {
            finishDock();
            return;
        }
        orb.parentElement.classList.add('agent-docking');
        dockTimer = setTimeout(finishDock, 240);
    }

    function closeChatWindow() {
        dockAgent({ preserveChat: false });
    }

    function restoreAgent() {
        clearOrbEdgeState();
        if (dockTimer) {
            clearTimeout(dockTimer);
            dockTimer = null;
            orb.parentElement.classList.remove('agent-docking');
        }
        if (!isDocked) return;
        isDocked = false;
        orb.parentElement.classList.remove('agent-docked', 'agent-dragging');
        orb.parentElement.style.left = '';
        orb.parentElement.style.top = '';
        orb.parentElement.style.right = '';
        orb.parentElement.style.bottom = '';
        orb.parentElement.style.transform = '';
        activateChat({ showSuggestions: showSuggestionsOnNextOpen && !isSending });
        // On touch/mobile the soft keyboard should not pop open the moment the orb expands.
        const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches;
        if (!isMobileAgentViewport() && !coarsePointer) textarea.focus();
    }

    function applyOrbPosition() {
        const saved = readOrbPosition();
        const pos = saved || getDefaultOrbPosition();
        orbEdge = saved?.edge || '';
        orb.parentElement.classList.toggle('agent-edge-peek', Boolean(orbEdge));
        orb.setAttribute('aria-label', orbEdge ? '点击恢复悬浮球；长按切换模块' : '展开助手；长按切换模块');
        if (orbEdge) {
            const docked = resolveOrbEdgePosition(orbEdge, pos.left, pos.top);
            if (docked.left !== pos.left || docked.top !== pos.top) {
                saveOrbPosition(docked.left, docked.top, orbEdge);
            }
            positionOrbAtEdge(orbEdge, docked.left, docked.top, false);
            ensureTopHandleAvoidance();
            return;
        }
        moveOrbTo(pos.left, pos.top);
    }

    function getDefaultOrbPosition() {
        return { left: window.innerWidth - 82, top: window.innerHeight - 82 };
    }

    function enableOrbDrag(button) {
        let startX = 0, startY = 0, startLeft = 0, startTop = 0;
        let pressing = false;
        let dragging = false;
        let longPressTimer = null;
        let radialActive = false;
        let activePointerId = null;

        const clearLongPress = () => {
            if (longPressTimer) {
                clearTimeout(longPressTimer);
                longPressTimer = null;
            }
        };

        const releasePointer = pointerId => {
            try {
                button.releasePointerCapture?.(pointerId);
            } catch (error) {
                // Synthetic or already-released pointer ids can throw; dragging still ends.
            }
        };

        const openRadialFromPress = () => {
            if (!pressing || !isDocked) return;
            radialActive = true;
            dragging = false;
            didDragOrb = true;
            button.parentElement.classList.remove('agent-dragging');
            openOrbRadialMenu();
        };

        button.addEventListener('pointerdown', event => {
            if (!isDocked) return;
            if (event.button !== undefined && event.button !== 0) return;
            // A new press recovers cleanly if the previous gesture was interrupted off-screen.
            if (radialActive || orbRadialOpen) {
                if (typeof orbRadialCancelPress === 'function') orbRadialCancelPress();
                if (orbRadialOpen) closeOrbRadialMenu();
            }
            pressing = true;
            activePointerId = event.pointerId;
            dragging = false;
            didDragOrb = false;
            stopOrbEdgeAnimation();
            startX = event.clientX;
            startY = event.clientY;
            const rect = button.parentElement.getBoundingClientRect();
            startLeft = rect.left;
            startTop = rect.top;
            button.parentElement.classList.add('agent-dragging');
            try {
                button.setPointerCapture?.(event.pointerId);
            } catch (error) {
                // Pointer capture is a best-effort refinement; window-level fallbacks still work.
            }
            clearLongPress();
            longPressTimer = setTimeout(() => {
                longPressTimer = null;
                openRadialFromPress();
            }, ORB_LONG_PRESS_MS);
        });

        button.addEventListener('pointermove', event => {
            if (!pressing || event.pointerId !== activePointerId) return;
            const dx = event.clientX - startX;
            const dy = event.clientY - startY;

            if (radialActive) {
                // Ignore tiny jitter so opening the menu cannot immediately select a module.
                if (Math.hypot(dx, dy) >= ORB_RADIAL_ARM_DISTANCE) {
                    updateOrbRadialSelection(event.clientX, event.clientY);
                } else {
                    applyOrbRadialSelection(null);
                }
                if (event.cancelable) event.preventDefault();
                return;
            }

            if (!dragging) {
                if (Math.hypot(dx, dy) <= ORB_LONG_PRESS_TOLERANCE) return;
                clearLongPress();
                dragging = true;
                didDragOrb = true;
                if (orbEdge) {
                    // Dragging a tucked orb pops it fully into view before it follows the pointer.
                    const rect = button.parentElement.getBoundingClientRect();
                    const visible = getOrbVisiblePosition(rect.left, rect.top);
                    startLeft = visible.left;
                    startTop = visible.top;
                    orbEdge = '';
                    button.parentElement.classList.remove('agent-edge-peek');
                    button.setAttribute('aria-label', '展开助手；长按切换模块');
                    saveOrbPosition(visible.left, visible.top);
                }
            }
            moveOrbTo(startLeft + dx, startTop + dy);
        });

        orbRadialCancelPress = () => {
            clearLongPress();
            pressing = false;
            dragging = false;
            radialActive = false;
            activePointerId = null;
            button.parentElement.classList.remove('agent-dragging');
        };

        const finishPointer = (event, cancelled) => {
            if (!pressing || event.pointerId !== activePointerId) return;
            pressing = false;
            activePointerId = null;
            clearLongPress();
            releasePointer(event.pointerId);
            button.parentElement.classList.remove('agent-dragging');

            if (radialActive) {
                const target = cancelled ? '' : orbRadialSelectedTarget;
                radialActive = false;
                closeOrbRadialMenu();
                if (target) switchOrbModule(target);
                return;
            }

            if (!dragging) return;
            dragging = false;
            if (!cancelled) {
                const rect = button.parentElement.getBoundingClientRect();
                settleOrbAfterDrag(rect.left, rect.top);
            }
        };

        button.addEventListener('pointerup', event => finishPointer(event, false));
        button.addEventListener('pointercancel', event => finishPointer(event, true));
        button.addEventListener('contextmenu', event => event.preventDefault());
    }

    function createOrbRadialMenu() {
        if (orbRadialEl) return orbRadialEl;
        const overlay = document.createElement('div');
        overlay.id = 'agent-orb-radial';
        overlay.className = 'agent-orb-radial';
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML = [
            '<div class="agent-orb-radial__stage">',
            '    <div class="agent-orb-radial__ring" aria-hidden="true"></div>',
            '    <div class="agent-orb-radial__hub" aria-hidden="true">',
            '        <span class="agent-orb-radial__hub-label">Agent</span>',
            '        <span class="agent-orb-radial__hub-sub">模块</span>',
            '    </div>',
            '    <div class="agent-orb-radial__menu" role="menu" aria-label="切换模块"></div>',
            '    <p class="agent-orb-radial__hint" role="status" aria-live="polite">滑到模块小球上松手切换</p>',
            '</div>'
        ].join('');
        const menu = overlay.querySelector('.agent-orb-radial__menu');
        orbRadialItems = ORB_MODULES.map((entry, index) => {
            const slot = document.createElement('div');
            slot.className = 'agent-orb-radial__slot';
            slot.style.setProperty('--orb-angle', `${-90 + index * 40}deg`);
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'agent-orb-radial__item';
            item.dataset.target = entry.target;
            item.setAttribute('role', 'menuitem');
            item.setAttribute('aria-label', `切换到${entry.label}`);
            const label = document.createElement('span');
            label.className = 'agent-orb-radial__label';
            label.textContent = entry.label;
            item.appendChild(label);
            slot.appendChild(item);
            menu.appendChild(slot);
            return item;
        });
        document.body.appendChild(overlay);
        orbRadialEl = overlay;
        return overlay;
    }

    function positionOrbRadialMenu(overlay) {
        const style = getComputedStyle(overlay);
        const radius = parseFloat(style.getPropertyValue('--orb-radial-radius')) || 82;
        const size = parseFloat(style.getPropertyValue('--orb-radial-size')) || 52;
        const pad = 10;
        const extent = radius + size / 2 + pad;
        const rect = orb.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const middleX = window.innerWidth / 2;
        const middleY = window.innerHeight / 2;
        const minX = Math.min(extent, middleX);
        const maxX = Math.max(window.innerWidth - extent, middleX);
        const minY = Math.min(extent, middleY);
        const maxY = Math.max(window.innerHeight - extent, middleY);
        const x = Math.min(Math.max(centerX, minX), maxX);
        const y = Math.min(Math.max(centerY, minY), maxY);
        overlay.style.setProperty('--orb-radial-x', `${Math.round(x)}px`);
        overlay.style.setProperty('--orb-radial-y', `${Math.round(y)}px`);
        // The orb is usually docked near the bottom edge; put the hint above the ring then.
        const roomBelow = window.innerHeight - (y + radius + size / 2 + 48);
        overlay.classList.toggle('agent-orb-radial--hint-above', roomBelow < 0);
    }

    function openOrbRadialMenu() {
        const overlay = createOrbRadialMenu();
        if (!overlay) return;
        positionOrbRadialMenu(overlay);
        orbRadialOpen = true;
        orbRadialSelectedTarget = '';
        orbRadialItems.forEach(item => {
            item.classList.remove('is-selected');
            item.removeAttribute('aria-current');
        });
        const hint = overlay.querySelector('.agent-orb-radial__hint');
        if (hint) hint.textContent = '滑到模块小球上松手切换';
        overlay.classList.add('is-open');
        overlay.setAttribute('aria-hidden', 'false');
        orb.parentElement.classList.add('agent-orb-radial-open');
        try {
            navigator.vibrate?.(12);
        } catch (error) {
            // Haptics are optional.
        }
    }

    function closeOrbRadialMenu() {
        if (!orbRadialEl || !orbRadialOpen) return;
        orbRadialOpen = false;
        orbRadialSelectedTarget = '';
        orbRadialEl.classList.remove('is-open');
        orbRadialEl.setAttribute('aria-hidden', 'true');
        orbRadialItems.forEach(item => {
            item.classList.remove('is-selected');
            item.removeAttribute('aria-current');
        });
        const hint = orbRadialEl.querySelector('.agent-orb-radial__hint');
        if (hint) hint.textContent = '滑到模块小球上松手切换';
        orb.parentElement.classList.remove('agent-orb-radial-open');
    }

    function applyOrbRadialSelection(item) {
        const target = item?.dataset.target || '';
        if (target === orbRadialSelectedTarget) return;
        orbRadialSelectedTarget = target;
        orbRadialItems.forEach(candidate => {
            const selected = candidate === item;
            candidate.classList.toggle('is-selected', selected);
            if (selected) candidate.setAttribute('aria-current', 'true');
            else candidate.removeAttribute('aria-current');
        });
        const entry = ORB_MODULES.find(module => module.target === target);
        const hint = orbRadialEl?.querySelector('.agent-orb-radial__hint');
        if (hint) hint.textContent = entry ? `松手切换到「${entry.label}」` : '滑到模块小球上松手切换';
    }

    function updateOrbRadialSelection(x, y) {
        if (!orbRadialOpen) return;
        let best = null;
        let bestDistance = Infinity;
        orbRadialItems.forEach(item => {
            const rect = item.parentElement.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const distance = Math.hypot(x - centerX, y - centerY);
            if (distance <= rect.width / 2 + 12 && distance < bestDistance) {
                best = item;
                bestDistance = distance;
            }
        });
        applyOrbRadialSelection(best);
    }

    function switchOrbModule(target) {
        if (!target) return;
        const menuItem = document.querySelector(`.menu-item[data-target="${cssEscape(target)}"]`);
        if (menuItem) menuItem.click();
    }

    const cancelOrbRadialInteraction = () => {
        if (typeof orbRadialCancelPress === 'function') orbRadialCancelPress();
        if (orbRadialOpen) closeOrbRadialMenu();
    };

    window.addEventListener('keydown', event => {
        if (event.key === 'Escape' && orbRadialOpen) cancelOrbRadialInteraction();
    });

    window.addEventListener('resize', cancelOrbRadialInteraction);
    window.addEventListener('blur', cancelOrbRadialInteraction);

    function moveOrbTo(left, top) {
        const wrapper = orb.parentElement;
        const maxLeft = Math.max(10, window.innerWidth - 68);
        const maxTop = Math.max(10, window.innerHeight - 68);
        const clampedLeft = Math.min(Math.max(10, left), maxLeft);
        const clampedTop = Math.min(Math.max(10, top), maxTop);
        wrapper.style.left = `${clampedLeft}px`;
        wrapper.style.top = `${clampedTop}px`;
        wrapper.style.right = 'auto';
        wrapper.style.bottom = 'auto';
        wrapper.style.transform = 'none';
    }

    function getOrbVisiblePosition(left, top) {
        const wrapper = orb.parentElement;
        const width = wrapper.offsetWidth || 58;
        const height = wrapper.offsetHeight || 58;
        const maxLeft = Math.max(ORB_VIEW_MARGIN, window.innerWidth - width - ORB_VIEW_MARGIN);
        const maxTop = Math.max(ORB_VIEW_MARGIN, window.innerHeight - height - ORB_VIEW_MARGIN);
        return {
            left: Math.min(Math.max(ORB_VIEW_MARGIN, left), maxLeft),
            top: Math.min(Math.max(ORB_VIEW_MARGIN, top), maxTop)
        };
    }

    function startOrbEdgeAnimation() {
        const wrapper = orb.parentElement;
        if (orbEdgeAnimTimer) clearTimeout(orbEdgeAnimTimer);
        wrapper.style.transition = 'left .22s cubic-bezier(.16, 1, .3, 1), top .22s cubic-bezier(.16, 1, .3, 1)';
        orbEdgeAnimTimer = setTimeout(() => {
            orbEdgeAnimTimer = null;
            wrapper.style.transition = '';
        }, 260);
    }

    function stopOrbEdgeAnimation() {
        if (orbEdgeAnimTimer) {
            clearTimeout(orbEdgeAnimTimer);
            orbEdgeAnimTimer = null;
        }
        orb.parentElement.style.transition = '';
    }

    function placeOrbAt(left, top, animate) {
        if (animate) startOrbEdgeAnimation();
        const wrapper = orb.parentElement;
        wrapper.style.left = `${left}px`;
        wrapper.style.top = `${top}px`;
        wrapper.style.right = 'auto';
        wrapper.style.bottom = 'auto';
        wrapper.style.transform = 'none';
    }

    function resolveOrbEdgePosition(edge, left, top) {
        // The engineering-mode handle sits at the top center above the orb's z-index,
        // so a top-docked orb would be covered and unclickable. Shift it beside the handle.
        if (edge !== 'top') return { left, top };
        const handle = document.getElementById('hcp-handle');
        if (!handle) return { left, top };
        const handleRect = handle.getBoundingClientRect();
        if (!handleRect.width || !handleRect.height) return { left, top };
        const width = orb.parentElement.offsetWidth || 58;
        const gap = ORB_VIEW_MARGIN;
        if (left + width <= handleRect.left - gap || left >= handleRect.right + gap) {
            return { left, top };
        }
        const maxLeft = Math.max(ORB_VIEW_MARGIN, window.innerWidth - width - ORB_VIEW_MARGIN);
        const leftCandidate = handleRect.left - gap - width;
        const rightCandidate = handleRect.right + gap;
        const preferLeft = left + width / 2 <= handleRect.left + handleRect.width / 2;
        const candidates = preferLeft
            ? [leftCandidate, rightCandidate]
            : [rightCandidate, leftCandidate];
        const candidate = candidates.find(value => value >= ORB_VIEW_MARGIN && value <= maxLeft);
        return candidate === undefined ? { left, top } : { left: candidate, top };
    }

    function ensureTopHandleAvoidance() {
        if (orbEdge !== 'top' || !isDocked) return;
        const handle = document.getElementById('hcp-handle');
        if (handle && handle.getBoundingClientRect().width) return;
        if (topHandleRetryTimer) return;
        // The Agent module mounts the engineering-mode handle asynchronously; re-apply once it exists.
        let attempts = 0;
        topHandleRetryTimer = setInterval(() => {
            attempts += 1;
            const mounted = document.getElementById('hcp-handle');
            const ready = Boolean(mounted && mounted.getBoundingClientRect().width);
            if (ready || attempts >= 50 || !isDocked || orbEdge !== 'top') {
                clearInterval(topHandleRetryTimer);
                topHandleRetryTimer = null;
                if (ready && isDocked && orbEdge === 'top') applyOrbPosition();
            }
        }, 200);
    }

    function positionOrbAtEdge(edge, left, top, animate) {
        const wrapper = orb.parentElement;
        const width = wrapper.offsetWidth || 58;
        const height = wrapper.offsetHeight || 58;
        const visible = getOrbVisiblePosition(left, top);
        const hiddenWidth = Math.min(width - 1, Math.round(width * ORB_EDGE_HIDDEN_RATIO));
        const hiddenHeight = Math.min(height - 1, Math.round(height * ORB_EDGE_HIDDEN_RATIO));
        if (edge === 'left') {
            placeOrbAt(-hiddenWidth, visible.top, animate);
        } else if (edge === 'right') {
            placeOrbAt(window.innerWidth - (width - hiddenWidth), visible.top, animate);
        } else if (edge === 'top') {
            placeOrbAt(visible.left, -hiddenHeight, animate);
        } else if (edge === 'bottom') {
            placeOrbAt(visible.left, window.innerHeight - (height - hiddenHeight), animate);
        }
    }

    function setOrbEdge(edge, left, top) {
        const docked = resolveOrbEdgePosition(edge, left, top);
        left = docked.left;
        top = docked.top;
        orbEdge = edge;
        const wrapper = orb.parentElement;
        wrapper.classList.toggle('agent-edge-peek', Boolean(edge));
        orb.setAttribute('aria-label', edge ? '点击恢复悬浮球；长按切换模块' : '展开助手；长按切换模块');
        saveOrbPosition(left, top, edge);
        if (!edge) {
            moveOrbTo(left, top);
            return;
        }
        positionOrbAtEdge(edge, left, top, true);
    }

    function settleOrbAfterDrag(left, top) {
        const wrapper = orb.parentElement;
        const width = wrapper.offsetWidth || 58;
        const height = wrapper.offsetHeight || 58;
        const distances = [
            { edge: 'left', distance: left },
            { edge: 'right', distance: window.innerWidth - left - width },
            { edge: 'top', distance: top },
            { edge: 'bottom', distance: window.innerHeight - top - height }
        ];
        let nearest = distances[0];
        distances.forEach(candidate => {
            if (candidate.distance < nearest.distance - 0.5) nearest = candidate;
        });
        if (nearest.distance <= ORB_EDGE_SNAP_DISTANCE) {
            setOrbEdge(nearest.edge, left, top);
            return;
        }
        setOrbEdge('', left, top);
    }

    function restoreOrbFromEdge() {
        if (!orbEdge) return;
        const saved = readOrbPosition();
        const fallback = getDefaultOrbPosition();
        const visible = getOrbVisiblePosition(
            Number.isFinite(saved?.left) ? saved.left : fallback.left,
            Number.isFinite(saved?.top) ? saved.top : fallback.top
        );
        orbEdge = '';
        const wrapper = orb.parentElement;
        wrapper.classList.remove('agent-edge-peek');
        orb.setAttribute('aria-label', '展开助手；长按切换模块');
        saveOrbPosition(visible.left, visible.top);
        startOrbEdgeAnimation();
        moveOrbTo(visible.left, visible.top);
    }

    function clearOrbEdgeState() {
        stopOrbEdgeAnimation();
        if (!orbEdge) return;
        orbEdge = '';
        orb.parentElement.classList.remove('agent-edge-peek');
        orb.setAttribute('aria-label', '展开助手；长按切换模块');
        const saved = readOrbPosition();
        if (saved?.edge) saveOrbPosition(saved.left, saved.top);
    }

    function readOrbPosition() {
        try {
            const raw = localStorage.getItem('AGENTMASTER_ORB_POSITION');
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (Number.isFinite(parsed.left) && Number.isFinite(parsed.top)) {
                const edge = ['left', 'right', 'top', 'bottom'].includes(parsed.edge) ? parsed.edge : '';
                return { left: parsed.left, top: parsed.top, edge };
            }
        } catch {
            return null;
        }
        return null;
    }

    function saveOrbPosition(left, top, edge = '') {
        const payload = { left, top };
        if (edge) payload.edge = edge;
        localStorage.setItem('AGENTMASTER_ORB_POSITION', JSON.stringify(payload));
    }

    function isMobileAgentViewport() {
        return mobileAgentMedia.matches;
    }

    let lastOperationContextUntil = 0;
    const OPERATION_CONTEXT_MS = 15 * 60 * 1000;

    function recentOperationContext() {
        if (Date.now() < lastOperationContextUntil) return true;
        const recent = messages
            .filter(message => message.role !== 'system')
            .slice(-6)
            .map(message => String(message.content || ''))
            .join('\n');
        return /(电子实验室|电路模拟|电路板|原理图|元件|仿真|芯片|模板|PCB|建模实验室|世界模型|工作流|逻辑拼图|数独|魔方|已搭建|已生成|已写入|已修改|已运行|已暂停)/.test(recent);
    }

    function isContextualOperationFollowup(raw, normalized) {
        if (!raw) return false;
        if (!recentOperationContext()) return false;
        if (raw.length > 120) return false;
        const knowledgeQuestion = /(解释|是什么|什么意思|含义|定义|用途|原理|为什么|为何|区别|谁|哪|何时|多少|科普|what|why|how|explain)/.test(normalized)
            && !/(改|加|换|用|优化|美化|复杂|简单|详细|丰富|完善|布局|排版|芯片|模板|再|继续|接着|重|搭|画|生成|运行|停止|调整|补|删|去掉)/.test(normalized);
        if (knowledgeQuestion) return false;
        const followupPattern = /(再|更|还|继续|接着|重|改|换|用|加|增加|多|少|删|去掉|补|优化|美化|复杂|简单|详细|丰富|完善|布局|排版|芯片|模板|元件|电路|仿真|运行|停止|搭|画|生成|设计|调整|好看|试试|可以|行|好)/;
        return raw.length <= 30 || followupPattern.test(raw);
    }

    function shouldAllowAgentTools(text) {
        const raw = String(text || '').trim();
        const normalized = normalizeText(raw);
        if (!normalized) return false;

        if (isContextualOperationFollowup(raw, normalized)) return true;
        if (isLikelyAnswerOnlyRequest(raw, normalized)) return false;
        return hasExplicitOperationIntent(raw, normalized);
    }

    function shouldAllowKnowledgeGraphRetrieval(text) {
        if (!pendingKnowledgeGraphContext) return false;
        const raw = String(text || '').trim();
        const normalized = normalizeText(raw);
        if (!normalized) return false;
        if (isConversationFollowup(raw)) return false;
        const answerIntent = isLikelyAnswerOnlyRequest(raw, normalized) ||
            ['节点', '知识图谱', '是什么', '解释', '说明', 'what', 'explain', 'meaning']
                .some(term => normalized.includes(normalizeText(term)));
        return answerIntent && !hasExplicitOperationIntent(raw, normalized);
    }

    function shouldRetrieveWorldKnowledge(text) {
        const raw = String(text || '').trim();
        const normalized = normalizeText(raw);
        if (!normalized || raw.length < 4) return false;
        if (isConversationFollowup(raw)) return false;
        if (isContextualOperationFollowup(raw, normalized)) return false;
        if (hasExplicitOperationIntent(raw, normalized)) return false;
        if (/^(?:你好|您好|hi|hello|hey|谢谢|多谢|再见|晚安|早上好|晚上好)[!！。,.，\s]*$/i.test(raw)) return false;
        if (/^(?:写|帮我写|生成|画|翻译|润色|续写|总结一下这|把这段)/.test(raw)) return false;
        return isLikelyAnswerOnlyRequest(raw, normalized);
    }

    function isLikelyAnswerOnlyRequest(raw, normalized) {
        const answerTerms = [
            '解释', '说明', '科普', '是什么', '什么意思', '含义', '定义', '用途', '原理', '为什么', '为何',
            '怎么', '如何', '介绍', '分析', '讲讲', '告诉我', '区别', '谁', '哪', '何时', '多少',
            'explain', 'what', 'why', 'how', 'who', 'where', 'when', 'which', 'meaning', 'definition'
        ];
        const hasAnswerTerm = answerTerms.some(term => normalized.includes(normalizeText(term))) ||
            /[?？]$/.test(raw);
        return hasAnswerTerm && !hasExplicitOperationIntent(raw, normalized);
    }

    function isPcbCodingIntent(raw, normalized) {
        const target = /(电子实验室|电路板|pcb|tsx|main\.tsx|左侧|代码面板|布线|原理图|焊盘|封装)/i.test(raw);
        const action = /(写|编写|生成|画|改|修改|重写|替换|更新|读取|看看|查看|编辑|排版|优化|检查|重建)/.test(raw);
        return target && action;
    }

    function isCircuitBuildIntent(raw, normalized) {
        const target = /(电路模拟|电路仿真|仿真电路|电路|circuit|falstad|示波器|波形|信号源)/i.test(raw);
        const action = /(搭|搭建|创建|生成|画|设计|仿真|模拟|运行|启动|暂停|停止|读取|看看|查看|修改|调整|替换|重建|做一个|来个)/.test(raw);
        return target && action;
    }

    function isWorldModelingRequest(raw) {
        const target = /(世界模型|世界生成|生成世界|生成场景|文生世界|aframe|a-frame|虚拟世界|3d世界|三维世界|三维场景|3d场景)/i.test(raw);
        const action = /(生成|创建|搭|做|画|写|修改|重做|打开|展示|渲染|保存|删除|读取|加|换)/.test(raw);
        const explanation = /(解释|说明|是什么|为什么|原理|介绍|区别|怎么|如何|教程|流程|源码|文档)/.test(raw);
        return target && action && !explanation;
    }

    function isWorldFollowupIntent(raw) {
        if (Date.now() > worldIntentContextUntil) return false;
        const explanation = /(解释|说明|是什么|为什么|原理|介绍|区别|怎么|如何|教程|流程)/.test(raw);
        if (explanation) return false;
        const continuity = /(世界|场景|aframe|a-frame|模型|环境|小屋|房间|城市|天空|灯光|颜色|重新生成|重做|再生成|加一盏|删掉|改成|换成)/i.test(raw);
        const imperative = /^\s*(重新|再|继续|接着|改|修|加|删|换|做|生成|创建)/.test(raw);
        return continuity || imperative;
    }

    function isIndustrialModelingRequest(raw) {
        const target = /(工业建模|three\.?js|three-live|cascade|cad|三维|3d|模型|建个模|建模|零件|汽车|齿轮|支架|壳体|外壳|机械)/i.test(raw);
        const action = /(建|做|画|生成|设计|创建|编写|写|修改|重做|导出|运行|优化|完善|改进|升级)/.test(raw);
        const explanation = /(解释|说明|是什么|为什么|原理|介绍|区别|怎么|如何|教程|流程)/.test(raw);
        return target && action && !explanation;
    }

    function isIndustrialFollowupIntent(raw) {
        if (Date.now() > industrialIntentContextUntil) return false;
        const explanation = /(解释|说明|是什么|为什么|原理|介绍|区别|怎么|如何|教程|流程)/.test(raw);
        if (explanation) return false;
        const continuity = /(齿轮|模型|零件|建模|three|threejs|three-live|网格|cascade|3d|三维|汽车|支架|壳体|重新画|重画|再做|再画|继续|接着|改大|改小|改成|修改|优化|完善|改进|升级|没看到|看不到|文本|动作|执行|工具|输出)/i.test(raw);
        const imperative = /^\s*(重新|再|继续|接着|改|修|画|建|做)/.test(raw);
        return continuity || imperative;
    }

    function hasExplicitOperationIntent(raw, normalized) {
        if (isPcbCodingIntent(raw, normalized)) { lastOperationContextUntil = Date.now() + OPERATION_CONTEXT_MS; return true; }
        if (isCircuitBuildIntent(raw, normalized)) { lastOperationContextUntil = Date.now() + OPERATION_CONTEXT_MS; return true; }
        if (isIndustrialModelingRequest(raw)) {
            industrialIntentContextUntil = Date.now() + INDUSTRIAL_INTENT_CONTEXT_MS;
            return true;
        }
        if (isIndustrialFollowupIntent(raw)) return true;
        if (isWorldModelingRequest(raw)) {
            worldIntentContextUntil = Date.now() + WORLD_INTENT_CONTEXT_MS;
            return true;
        }
        if (isWorldFollowupIntent(raw)) return true;
        const operationStarts = [
            '打开', '开启', '进入', '切换', '切到', '跳转', '转到', '导航到', '去', '点击', '点开', '选择',
            '输入', '填入', '填充', '设置', '搜索', '查找', '清空', '高亮', '滚动', '滚到', '聚焦',
            '刷新', '关闭', '后退', '前进', '打开窗口', '新窗口',
            'open', 'show', 'goto', 'switch', 'navigate', 'click', 'select', 'type', 'set', 'search',
            'find', 'clear', 'highlight', 'scroll', 'focus', 'reload', 'close', 'back', 'forward'
        ].map(normalizeText);
        if (operationStarts.some(term => normalized.startsWith(term))) return true;

        const helperPrefixes = ['帮我', '请帮我', '帮忙', '麻烦', '替我', '给我', '现在', '直接', 'please'];
        const hasHelperPrefix = helperPrefixes.some(prefix => normalized.startsWith(normalizeText(prefix)));
        if (!hasHelperPrefix) return false;

        const operationTerms = [
            '打开', '开启', '进入', '切换', '切到', '跳转', '转到', '导航', '去到', '点击', '点开', '选择',
            '输入', '填入', '填成', '填充', '设置', '搜索', '查找', '清空', '高亮', '滚动', '滚到', '聚焦',
            '刷新', '关闭', '后退', '前进', '搭建', '生成', '画一个', '仿真', 'open', 'show', 'goto', 'switch', 'navigate', 'click', 'select',
            'type', 'set', 'search', 'find', 'clear', 'highlight', 'scroll', 'focus', 'reload', 'close'
        ];
        return operationTerms.some(term => normalized.includes(normalizeText(term)));
    }

    async function tryRunFastCommand(text) {
        const raw = String(text || '').trim();
        const normalized = normalizeText(raw);
        if (!normalized) return null;

        const browserResult = matchFastBrowserCommand(raw, normalized);
        if (browserResult) {
            const result = await executeBrowserAction(browserResult);
            return { tool: result.message };
        }

        // UI operations must go through the agent tool flow so requested page actions are visible in the assistant pipeline.
        // Keep this fast path limited to browser/window commands above.
        return null;
    }

    function matchFastBrowserCommand(raw, normalized) {
        if (/^(windows|tabs|listwindows|listtabs|窗口列表|列出窗口|列出标签|标签列表)$/.test(normalized)) {
            return { action: 'list_windows' };
        }
        if (/^(当前窗口|聚焦当前|focuscurrent|focuswindow)$/.test(normalized)) {
            return { action: 'focus_current' };
        }
        if (/^(刷新窗口|刷新页面|reload|reloadwindow)$/.test(normalized)) {
            return { action: 'reload_window' };
        }
        if (/^(后退|返回|back)$/.test(normalized)) return { action: 'back' };
        if (/^(前进|forward)$/.test(normalized)) return { action: 'forward' };

        let match = raw.match(/^(?:打开窗口|新窗口|open window|new window)\s+(.+)$/i);
        if (match) return { action: 'new_window', url: match[1].trim() };

        match = raw.match(/^(?:切换窗口|切到窗口|switch window|focus window)\s+(.+)$/i);
        if (match) return { action: 'switch_window', target: match[1].trim() };

        match = raw.match(/^(?:关闭窗口|close window)\s+(.+)$/i);
        if (match) return { action: 'close_window', target: match[1].trim() };

        match = raw.match(/^(?:标记窗口|命名窗口|label window)\s+(.+)$/i);
        if (match) return { action: 'set_window_label', label: match[1].trim() };

        return null;
    }

    async function executeBrowserAction(args) {
        const action = args.action;
        switch (action) {
            case 'list_windows':
                return ok(formatWindowList(windowAgent.listWindows()), args.reason);
            case 'new_window':
                return windowAgent.openWindow(args.url || args.target || '', args.reason);
            case 'switch_window':
                return windowAgent.focusWindow(args.target || '', args.reason);
            case 'focus_current':
                window.focus();
                return ok(`Focused current project window ${windowAgent.id}`, args.reason);
            case 'close_window':
                return windowAgent.closeWindow(args.target || '', args.reason);
            case 'reload_window':
                return windowAgent.reloadWindow(args.target || '', args.reason);
            case 'back':
                return windowAgent.historyMove(args.target || '', -1, args.reason);
            case 'forward':
                return windowAgent.historyMove(args.target || '', 1, args.reason);
            case 'dispatch_ui_action':
                return windowAgent.dispatchUiAction(args.target || '', args.ui_action || {}, args.reason);
            case 'broadcast_ui_action':
                return windowAgent.broadcastUiAction(args.ui_action || {}, args.reason);
            case 'set_window_label':
                return windowAgent.setLabel(args.label || args.target || '', args.reason);
            default:
                throw new Error(`unknown browser action "${action}"`);
        }
    }

    function createBrowserWorkspaceAgent() {
        const channelName = 'AGENTMASTER_WORKSPACE_V1';
        const storageKey = 'AGENTMASTER_WINDOWS_V1';
        const selfId = getOrCreateWindowId();
        const openedRefs = new Map();
        const pending = new Map();
        const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(channelName) : null;

        const api = {
            id: selfId,
            listWindows,
            openWindow,
            focusWindow,
            closeWindow,
            reloadWindow,
            historyMove,
            dispatchUiAction,
            broadcastUiAction,
            setLabel
        };

        channel?.addEventListener('message', event => handleChannelMessage(event.data));
        window.addEventListener('storage', event => {
            if (event.key === storageKey) registerSelf();
        });
        window.addEventListener('focus', registerSelf);
        window.addEventListener('hashchange', registerSelf);
        window.addEventListener('beforeunload', () => {
            const registry = readRegistry();
            delete registry[selfId];
            writeRegistry(registry);
            channel?.postMessage({ type: 'agent-window-left', id: selfId });
        });

        registerSelf();
        channel?.postMessage({ type: 'agent-window-hello', id: selfId, state: getSelfState() });
        setInterval(registerSelf, 30000);

        return api;

        function getOrCreateWindowId() {
            try {
                if (!window.name || !window.name.startsWith('agentmaster:')) {
                    window.name = `agentmaster:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
                }
                return window.name.replace(/^agentmaster:/, '');
            } catch {
                return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
            }
        }

        function getSelfState() {
            const savedLabel = sessionStorage.getItem('AGENTMASTER_WINDOW_LABEL') || '';
            return {
                id: selfId,
                label: savedLabel,
                title: document.title || 'PzM Toolkit',
                url: location.href,
                hash: location.hash,
                section: getCurrentSection(),
                focused: document.hasFocus(),
                lastSeen: Date.now()
            };
        }

        function registerSelf() {
            const registry = readRegistry();
            registry[selfId] = getSelfState();
            writeRegistry(cleanRegistry(registry));
            channel?.postMessage({ type: 'agent-window-state', id: selfId, state: registry[selfId] });
        }

        function readRegistry() {
            try {
                return JSON.parse(localStorage.getItem(storageKey) || '{}') || {};
            } catch {
                return {};
            }
        }

        function writeRegistry(registry) {
            try {
                localStorage.setItem(storageKey, JSON.stringify(registry));
            } catch {
                // Storage can be unavailable in strict privacy modes.
            }
        }

        function cleanRegistry(registry) {
            const now = Date.now();
            for (const [id, item] of Object.entries(registry)) {
                if (!item || !item.lastSeen || now - item.lastSeen > 15000) delete registry[id];
            }
            return registry;
        }

        function listWindows() {
            registerSelf();
            const registry = cleanRegistry(readRegistry());
            writeRegistry(registry);
            return Object.values(registry).sort((a, b) => b.lastSeen - a.lastSeen);
        }

        function openWindow(url, reason) {
            const resolvedUrl = resolveWorkspaceUrl(url);
            const name = `agentmaster:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
            const ref = window.open(resolvedUrl, name, 'popup=no');
            if (!ref) {
                return ok(`Popup blocked while opening ${resolvedUrl}. Allow popups for this site and retry.`, reason);
            }
            openedRefs.set(name.replace(/^agentmaster:/, ''), ref);
            return ok(`Opened project window ${resolvedUrl}`, reason);
        }

        function focusWindow(target, reason) {
            const win = resolveWindow(target);
            if (!win) return ok(`No registered project window matched "${target}".\n${formatWindowList(listWindows())}`, reason);
            if (win.id === selfId) {
                window.focus();
                return ok(`Focused current project window ${selfId}`, reason);
            }
            const ref = openedRefs.get(win.id);
            if (ref && !ref.closed) {
                ref.focus();
                return ok(`Focused opened project window ${describeWindow(win)}`, reason);
            }
            channel?.postMessage({ type: 'agent-window-command', target: win.id, command: 'focus' });
            return ok(`Requested focus for project window ${describeWindow(win)}. Browser may require a user gesture.`, reason);
        }

        function closeWindow(target, reason) {
            const win = resolveWindow(target);
            if (!win) return ok(`No registered project window matched "${target}".`, reason);
            if (win.id === selfId) return ok('Refusing to close the current assistant window from itself.', reason);
            const ref = openedRefs.get(win.id);
            if (ref && !ref.closed) {
                ref.close();
                return ok(`Closed opened project window ${describeWindow(win)}`, reason);
            }
            channel?.postMessage({ type: 'agent-window-command', target: win.id, command: 'close' });
            return ok(`Requested close for project window ${describeWindow(win)}. Browser may block script-close for tabs not opened by this page.`, reason);
        }

        function reloadWindow(target, reason) {
            const win = resolveWindow(target) || (target ? null : getSelfState());
            if (!win) return ok(`No registered project window matched "${target}".`, reason);
            if (win.id === selfId) {
                location.reload();
                return ok('Reloading current project window.', reason);
            }
            channel?.postMessage({ type: 'agent-window-command', target: win.id, command: 'reload' });
            return ok(`Requested reload for project window ${describeWindow(win)}`, reason);
        }

        function historyMove(target, direction, reason) {
            const win = resolveWindow(target) || (target ? null : getSelfState());
            if (!win) return ok(`No registered project window matched "${target}".`, reason);
            const command = direction < 0 ? 'back' : 'forward';
            if (win.id === selfId) {
                direction < 0 ? history.back() : history.forward();
                return ok(`Requested ${command} in current project window.`, reason);
            }
            channel?.postMessage({ type: 'agent-window-command', target: win.id, command });
            return ok(`Requested ${command} in project window ${describeWindow(win)}`, reason);
        }

        async function dispatchUiAction(target, uiAction, reason) {
            const win = resolveWindow(target);
            if (!win) throw new Error(`window not found: ${target}`);
            if (win.id === selfId) return executeUiAction(uiAction);
            const result = await requestRemote(win.id, { command: 'ui_action', args: uiAction });
            return ok(`Remote ${describeWindow(win)}: ${result.message || 'action completed'}`, reason);
        }

        async function broadcastUiAction(uiAction, reason) {
            const windows = listWindows();
            if (!windows.length) throw new Error('no registered project windows');
            const local = [];
            const remote = [];
            for (const win of windows) {
                if (win.id === selfId) {
                    const localResult = await executeUiAction(uiAction);
                    local.push(localResult.message);
                } else {
                    remote.push(requestRemote(win.id, { command: 'ui_action', args: uiAction }).catch(err => ({ message: err.message })));
                }
            }
            const remoteResults = await Promise.all(remote);
            return ok(`Broadcast completed:\n${[...local, ...remoteResults.map(item => item.message)].join('\n')}`, reason);
        }

        function setLabel(label, reason) {
            const next = String(label || '').trim().slice(0, 48);
            sessionStorage.setItem('AGENTMASTER_WINDOW_LABEL', next);
            registerSelf();
            return ok(`Set current project window label to "${next || 'blank'}"`, reason);
        }

        function requestRemote(targetId, payload) {
            if (!channel) return Promise.reject(new Error('BroadcastChannel is not available in this browser'));
            const requestId = `${selfId}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`;
            channel.postMessage({ type: 'agent-window-request', target: targetId, requestId, source: selfId, payload });
            return new Promise((resolve, reject) => {
                const timer = setTimeout(() => {
                    pending.delete(requestId);
                    reject(new Error(`remote window ${targetId} timed out`));
                }, 5000);
                pending.set(requestId, { resolve, reject, timer });
            });
        }

        function handleChannelMessage(message) {
            if (!message || message.id === selfId || message.source === selfId) return;
            if (message.type === 'agent-window-hello' || message.type === 'agent-window-state') {
                const registry = readRegistry();
                registry[message.id] = message.state;
                writeRegistry(cleanRegistry(registry));
                if (message.type === 'agent-window-hello') registerSelf();
                return;
            }
            if (message.type === 'agent-window-left') {
                const registry = readRegistry();
                delete registry[message.id];
                writeRegistry(registry);
                return;
            }
            if (message.type === 'agent-window-command' && message.target === selfId) {
                runWindowCommand(message.command);
                return;
            }
            if (message.type === 'agent-window-request' && message.target === selfId) {
                handleRemoteRequest(message);
                return;
            }
            if (message.type === 'agent-window-response') {
                const item = pending.get(message.requestId);
                if (!item) return;
                clearTimeout(item.timer);
                pending.delete(message.requestId);
                message.ok ? item.resolve(message.result) : item.reject(new Error(message.error || 'remote action failed'));
            }
        }

        function runWindowCommand(command) {
            if (command === 'focus') window.focus();
            if (command === 'close') window.close();
            if (command === 'reload') location.reload();
            if (command === 'back') history.back();
            if (command === 'forward') history.forward();
        }

        async function handleRemoteRequest(message) {
            try {
                let result;
                if (message.payload?.command === 'ui_action') {
                    result = await executeUiAction(message.payload.args || {});
                } else {
                    throw new Error(`unknown remote command: ${message.payload?.command}`);
                }
                channel?.postMessage({ type: 'agent-window-response', requestId: message.requestId, source: selfId, ok: true, result });
            } catch (err) {
                channel?.postMessage({ type: 'agent-window-response', requestId: message.requestId, source: selfId, ok: false, error: err.message });
            }
        }

        function resolveWindow(target) {
            const query = normalizeText(target);
            const windows = listWindows();
            if (!query) return windows.find(item => item.focused) || windows[0] || null;
            return windows.find(item => {
                return normalizeText(item.id) === query ||
                    normalizeText(item.id).includes(query) ||
                    normalizeText(item.label).includes(query) ||
                    normalizeText(item.title).includes(query) ||
                    normalizeText(item.url).includes(query) ||
                    normalizeText(item.section).includes(query);
            }) || null;
        }

        function resolveWorkspaceUrl(rawUrl) {
            const raw = String(rawUrl || '').trim();
            if (!raw) return location.href;
            const mapped = normalizeTarget(raw);
            if (document.querySelector(`.menu-item[data-target="${cssEscape(mapped)}"]`)) {
                const url = new URL(location.href);
                url.hash = mapped;
                return url.href;
            }
            if (raw.startsWith('#')) {
                const url = new URL(location.href);
                url.hash = raw.slice(1);
                return url.href;
            }
            try {
                const url = new URL(raw, location.href);
                if (url.origin !== location.origin) {
                    return url.href;
                }
                return url.href;
            } catch {
                const url = new URL(location.href);
                url.hash = mapped || raw;
                return url.href;
            }
        }
    }

    function formatWindowList(windows) {
        if (!windows.length) return 'No registered project windows.';
        return windows.map((win, index) => {
            const marker = win.id === windowAgent.id ? '*' : ' ';
            return `${marker}${index + 1}. ${describeWindow(win)} section=${win.section || 'unknown'} ${win.focused ? '[focused]' : ''}`;
        }).join('\n');
    }

    function describeWindow(win) {
        const label = win.label ? `${win.label} ` : '';
        const shortId = String(win.id || '').slice(0, 8);
        const title = String(win.title || 'PzM Toolkit').slice(0, 42);
        return `${label}[${shortId}] ${title}`;
    }

    function getAgentConfig() {
        const config = window.AGENTMASTER_CONFIG || {};
        const model = config.model || localStorage.getItem('AGENTMASTER_MODEL') || 'deepseek-flash';
        const storedNativeTools = localStorage.getItem('AGENTMASTER_USE_NATIVE_TOOLS');
        return {
            chatUrl: config.chatUrl || localStorage.getItem('CIPHERTOOL_CHAT_API_URL') || resolveBackendChatUrl(),
            model: normalizeDeepSeekModel(model),
            useNativeTools: storedNativeTools === null
                ? config.useNativeTools !== false
                : storedNativeTools === 'true'
        };
    }

    function normalizeDeepSeekModel(model) {
        const normalized = String(model || '').trim();
        if (normalized === 'deepseek-flash' || normalized === 'deepseek-v4-pro') return normalized;
        // 历史模型名及版本号写法统一归一到 V4.1-Flash-1017 的稳定模型名。
        if (normalized === 'deepseek-v4-flash'
            || normalized === 'deepseek-v4-flash-vision-exp'
            || normalized === 'deepseek-v4.1-flash'
            || normalized === 'deepseek-v4-1-flash'
            || normalized === 'deepseek-v4.1-flash-1017'
            || normalized === 'deepseek-v4-1-flash-1017'
            || normalized === 'deepseek-v4.1'
            || normalized === 'deepseekv4.1'
            || normalized === 'deepseekv4'
            || normalized === 'deepseek-v4') {
            return 'deepseek-flash';
        }
        return normalized || 'deepseek-flash';
    }

    function resolveBackendChatUrl() {
        const base = (() => {
            try {
                const override = window.CIPHERTOOL_API_BASE || localStorage.getItem('CIPHERTOOL_API_BASE') || '';
                if (/^https?:\/\//i.test(override)) {
                    return override.replace(/\/+$/, '');
                }
            } catch {
                // Fall through to local backend.
            }
            return 'http://127.0.0.1:8080';
        })();
        return `${base}/api/chat/completions`;
    }

    // 使用说明第一步演示长按展开效果：由说明脚本控制开关径向模块菜单。
    window.addEventListener('pzm:orb-radial-demo', event => {
        const open = Boolean(event.detail && event.detail.open);
        if (open) {
            if (!isDocked || orbRadialOpen) return;
            openOrbRadialMenu();
        } else if (orbRadialOpen) {
            closeOrbRadialMenu();
        }
    });
});

/* 前端构建更新检测
 * 安卓 App 是 WebView 壳，页面可能长时间不重新加载；前端修好上线后，App 里仍在跑旧脚本
 * （长按语音就是一个典型：网页已恢复，App 里还是旧版）。页面重新可见时对比线上 index.html
 * 引用的带版本号资源，发现新构建就刷新一次，让壳里的页面跟上网页。
 */
(function () {
    'use strict';
    if (window.__pzmBuildWatchInstalled) return;
    window.__pzmBuildWatchInstalled = true;

    var CHECK_DELAY_MS = 400;
    var checking = false;

    function collectVersioned(entries) {
        var assets = Object.create(null);
        for (var i = 0; i < entries.length; i += 1) {
            var match = String(entries[i] || '').match(/^(.*?)\?v=([\w.\-]+)$/);
            if (!match) continue;
            try {
                var url = new URL(match[1], location.href);
                if (url.origin !== location.origin) continue;
                assets[url.pathname] = match[2];
            } catch (error) {
                // 非法 URL 忽略。
            }
        }
        return assets;
    }

    function loadedAssets() {
        var nodes = document.querySelectorAll('script[src],link[href]');
        var entries = [];
        for (var i = 0; i < nodes.length; i += 1) {
            entries.push(nodes[i].getAttribute('src') || nodes[i].getAttribute('href'));
        }
        return collectVersioned(entries);
    }

    function indexAssets(html) {
        var entries = [];
        var pattern = /(?:src|href)\s*=\s*["']([^"']+\?v=[\w.\-]+)["']/gi;
        var match;
        while ((match = pattern.exec(html))) entries.push(match[1]);
        return collectVersioned(entries);
    }

    function hasNewBuild(loaded, latest) {
        for (var path in latest) {
            // 只比较两边都有的构建资源；index.html 里的图片等非脚本资源不参与判断。
            if (!Object.prototype.hasOwnProperty.call(loaded, path)) continue;
            if (loaded[path] !== latest[path]) return true;
        }
        return false;
    }

    // 页面里的 Agent 草稿/附件、已打开的会话、正在生成的回答和工程模式都只保存在页面
    // 内存或页面级状态中；自动刷新会把这些现场清空（用户反馈导入文件/上传图片后附件
    // 自动消失、工程模式被退出）。有这些现场时先不刷新，等下一次回到前台且空闲再更新。
    function pageHasActiveWork() {
        try {
            var input = document.getElementById('user-input');
            if (input && String(input.value || '').trim()) return true;
            var attachmentList = document.getElementById('attachment-list');
            if (attachmentList && attachmentList.querySelector('.attachment-chip')) return true;
            if (document.body.classList.contains('pzm-engineering-mode')) return true;
            var manager = window.historyManager;
            if (manager && typeof manager.isEngineeringMode === 'function' && manager.isEngineeringMode()) return true;
            var agentContainer = document.getElementById('damoxing-container');
            var agentVisible = Boolean(agentContainer && getComputedStyle(agentContainer).display !== 'none');
            if (agentVisible) {
                var sendTag = document.querySelector('#send-message .cyber-button__tag');
                var sendLabel = sendTag ? String(sendTag.textContent || '').trim() : '';
                if (sendLabel && sendLabel !== '发送') return true;
                if (manager && typeof manager.getCurrentChatId === 'function') {
                    var chatId = manager.getCurrentChatId();
                    if (chatId && typeof manager.getMessages === 'function') {
                        var messages = manager.getMessages(chatId);
                        if (Array.isArray(messages) && messages.length > 0) return true;
                    }
                }
            }
        } catch (error) {
            // 状态读取异常时保守跳过本次刷新，避免误丢用户内容。
            return true;
        }
        return false;
    }

    function checkForBuild() {
        if (checking || document.visibilityState !== 'visible') return;
        checking = true;
        var loaded = loadedAssets();
        fetch(new URL('index.html', location.href).href + '?_build_check=' + Date.now(), {
            cache: 'no-store',
            credentials: 'same-origin'
        }).then(function (response) {
            return response.ok ? response.text() : '';
        }).then(function (html) {
            if (html && hasNewBuild(loaded, indexAssets(html))) {
                if (pageHasActiveWork()) return;
                location.reload();
            }
        }).catch(function () {
            // 网络异常时保留当前页面，下次回到前台再检查。
        }).then(function () {
            checking = false;
        });
    }

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') setTimeout(checkForBuild, CHECK_DELAY_MS);
    });
    window.addEventListener('pageshow', function (event) {
        if (event.persisted) setTimeout(checkForBuild, CHECK_DELAY_MS);
    });
})();

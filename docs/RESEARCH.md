# Research

What was found on December 27, 2026, before the office was built. Star counts and product news are from that day, and some project pages came from stored copies a few weeks old.

## What exists

None of the 11 open source 3D agent offices found is realistic. Their style was judged from their own descriptions, not by running them.

| Project | Look | What to learn from it |
|---|---|---|
| [Pixel Agents](https://github.com/pablodelucca/pixel-agents) | 2D pixel art, about 10,800 stars | A speech bubble shows when an agent waits for you |
| [Claw3D](https://github.com/iamlukethedev/Claw3D) | Stylised 3D, about 2,500 stars | The camera can stay with one agent, and agents meet at a table |
| [agent-floor](https://github.com/develop212/agent-floor) | Stylised 3D in glass offices | Each state has its own body language |
| [onuohasilver/agent-office](https://github.com/onuohasilver/agent-office) | Stylised 3D desktop app | The kind of work decides where an agent goes |
| [The Delegation](https://github.com/arturitu/the-delegation) | Stylised 3D | Smooth crowds, but its models are for non-commercial use only |

Large immersive offices for people have closed: Microsoft ended [Mesh](https://www.directionsonmicrosoft.com/microsoft-is-finally-nixing-its-mesh-mixed-reality-efforts/) in December 2025 and Meta ended [Workrooms](https://www.meta.com/help/quest/2464765133873078/) in February 2026. [Gather](https://www.gather.town/blog/2026-year-in-review), which runs in a browser, is still shipping.

Our reading is that an agent office earns its place by answering one question quickly: who needs me? No study was found that compares a 3D view of agents with a plain list.

## Realism

Light does most of the work: bounced daylight, soft shadows, and reflections that fit the room. That is a judgement from the sources and from building this.

- three.js' WebGL 2 renderer is still maintained and [recommended for WebGL 2 apps](https://threejs.org/manual/pages/webgpurenderer.html).
- WebGPU allows better live light, but [support on Linux still depends on the graphics card](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status).
- Unity on the web has [no live bounced light](https://docs.unity.com/en-us/engine/6000.7/manual/platform-specific/webgl/develop/graphics/web-gpu/limitations).
- Unreal streams video from a rented machine, and [Microsoft's design assumes one viewer stream per graphics machine](https://learn.microsoft.com/sv-se/gaming/azure/reference-architectures/unreal-pixel-streaming-in-azure).

## People

| Source | Realism | May it be used on a web page? |
|---|---|---|
| [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | Good at room distance | Yes, if the licence notice stays with it |
| [MakeHuman](https://github.com/makehumancommunity/mpfb2) | Medium | Yes, no credit needed |
| [MetaHuman](https://www.metahuman.com/en-US/license) | Highest | Not confirmed. The full licence couldn't be read |
| [Renderpeople](https://renderpeople.com/general-terms-and-conditions/) | High, from scans | Likely not. Its terms bar files that visitors can extract |
| [Ready Player Me](https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/) | | No. The service closed on January 31, 2026 |

What keeps movement believable: walking speed matches the recorded steps, sitting down and standing up are recorded movements, hands are placed on the keyboard, and nobody moves in step with anybody else.

## Connecting agents

- [Claude Code hooks](https://code.claude.com/docs/en/hooks.md) report each step, the end of a turn and questions.
- [Codex hooks](https://learn.chatgpt.com/docs/hooks) use nearly the same format.
- [LangGraph](https://docs.langchain.com/oss/python/langgraph/event-streaming.md) and [CrewAI](https://docs.crewai.com/v1.15.54/en/concepts/event-listener.md) report similar events, so they could be added as sources.
- Two rules taken from other projects: never [show work that isn't happening](https://github.com/KbWen/agent-virtual-office), and show a silent agent as [unknown, not failed](https://github.com/vitormenoli/agent-office-3d).

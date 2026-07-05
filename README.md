# USC2026 Stream Overlay

Tosu-based osu! tournament livestream overlay for [USA States Cup 2026](https://osu.ppy.sh/community/forums/topics/2209436?n=1). Watch live on Twitch at [usa_states_cup_osu](https://twitch.tv/usa_states_cup_osu).

## Requirements

- [tosu](https://github.com/tosuapp/tosu) >=4.22.3

## OBS osu! client setup

| client | x    | y    |
|--------|------|------|
| 0      | 240  | 196  |
| 1      | 0    | 556  |
| 2      | 480  | 556  |
| 3      | 1200 | 196  |
| 4      | 960  | 556  |
| 5      | 1440 | 556  |

## NodeCG bundle

The mappool scene has been ported to NodeCG — see [`usc-nodecg-bundle/`](usc-nodecg-bundle/README.md).
The remaining scenes (`main`, `names`, `winner`) are still served via tosu.

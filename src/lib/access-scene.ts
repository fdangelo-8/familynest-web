/*
 * Colours and shapes of the picture of the access pages (`TodayScene
 * shape="accesso"`, specification 553 §2.3). They are not part of the token
 * palette: the colours of a picture live only in the picture, and here, outside
 * the CSS and the UI components, where nothing may write a colour by hand.
 */

export const ACCESS_SCENE = {
  viewBox: "0 0 720 800",
  hillBack: "M0 556 C120 538 240 540 330 558 S560 640 720 616 V800 H0 Z",
  hillFront: "M0 662 C180 640 420 650 560 680 S680 700 720 690 V800 H0 Z",
  roof: "288,554 360,486 432,554",
  roofColor: "#0D363D",
  light: {
    sky: ["#3F4A86", "#765981", "#965F71", "#81595E"],
    sun: "#B7A583",
    hillBack: "#31515E",
    house: "#869191",
    window: "#89856D",
    hillFront: "#1B3C47",
  },
  dark: {
    sky: ["#091C35", "#122D43"],
    moon: "#EEF2F7",
    moonShadow: "#10293F",
    star: "#E8EEF6",
    hillBack: "#14333F",
    house: "#778A8F",
    window: "#86856D",
    hillFront: "#0E2C35",
  },
} as const;

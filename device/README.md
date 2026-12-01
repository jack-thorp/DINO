# Wahoo Timer
Version 0.1

## Test locally

From the project root, run:

```sh
python3 -m http.server 8000
```

Then open [http://localhost:8000/device/](http://localhost:8000/device/) in a browser.



While developing, use these temporary keyboard controls:

- `Space` or `Enter`: start/pause the timer
- `T`: add a catch immediately and display the fish reveal
- `Y`: toggle between the ocean and weigh-station displays

```js
window.wahooTimer.start();
window.wahooTimer.pause();
window.wahooTimer.toggle();
window.wahooTimer.addTestCatch();
window.wahooTimer.showWeighStation();
window.wahooTimer.toggleWeighStation();
```
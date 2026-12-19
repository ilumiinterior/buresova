import { events } from '@photo-sphere-viewer/core';
import { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin';

const sensitivity = 0.65;
const limitPitch = angle => Math.max(-Math.PI / 2, Math.min(Math.PI / 2, angle));
const angleDelta = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// Keep PSV's permission flow, toolbar toggle and sensor lifecycle. PSV 5.14
// exposes the orientation controls to its render handler but has no gain option.
export class TourGyroscope extends GyroscopePlugin {
  stop() {
    this.previous = this.target = null;
    super.stop();
  }

  handleEvent(event) {
    // PSV also emits stop-all when a finger starts dragging or a scene loads.
    if (event instanceof events.StopAllEvent || !this.isEnabled()) return;

    const position = this.viewer.getPosition();
    if (event instanceof events.BeforeRotateEvent) {
      // Apply manual panning to the same target without disabling the sensor.
      event.preventDefault();
      this.target ??= { ...position };
      this.target.yaw += angleDelta(event.position.yaw - position.yaw);
      this.target.pitch = limitPitch(this.target.pitch + event.position.pitch - position.pitch);
      return;
    }

    if (!(event instanceof events.BeforeRenderEvent)) return;
    this.target ??= { ...position };
    if (this.controls?.deviceOrientation && this.controls.update()) {
      this.direction ??= this.controls.object.position.clone();
      this.controls.object.getWorldDirection(this.direction);
      const sample = this.viewer.dataHelper.vector3ToSphericalCoords(this.direction);
      if (this.previous) {
        // Scale relative movement so enabling gyro keeps the current view.
        this.target.yaw += sensitivity * angleDelta(sample.yaw - this.previous.yaw);
        this.target.pitch = limitPitch(this.target.pitch - sensitivity * (sample.pitch - this.previous.pitch));
      }
      this.previous = sample;
    }
    this.viewer.dynamics.position.goto(this.target, 2);
  }
}

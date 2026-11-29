import { remove } from "mobx";
import { types } from "mobx-state-tree";
import { cast } from "mobx-state-tree"



const Stopping = types.model({
  title: types.optional(types.string, ""),   // Lunch, Start 2nd Day, End 1st Day
  remarks: types.optional(types.string, ""),   //
  place: types.optional(types.string, ""),
  latitude: types.optional(types.number, 0),
  longitude: types.optional(types.number, 0),
  day: types.optional(types.string, "1"),
  time: types.optional(types.string, ""),
  waitingTime: types.optional(types.string, "0 mins"),
})
.actions((self) => ({
  reset() {
      console.log("self::"+self);
      self.place = "";
      self.latitude = 0;
      self.longitude = 0;
      self.time= "";
      self.day= "1";
      self.waitingTime= "0 mins";
      self.title= "";
      self.remarks= "";
  },
  setTime(time) {
    self.time = time;
  },
  setDay(day) {
    self.day = day;
  },
  setWaitingTime(waitingTime) {
    self.waitingTime = waitingTime;
  },
  setTitle(title) {
    self.title = title;
  },
  setPlace(place) {
    self.place = place;
  },
  setLatitude(latitude) {
    self.latitude = latitude;
  },
  setLongitude(longitude) {
    self.longitude = longitude;
  }
})
);

export default Stopping;
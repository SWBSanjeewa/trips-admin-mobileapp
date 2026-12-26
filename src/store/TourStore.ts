import { remove } from "mobx";
import { types } from "mobx-state-tree";
import Stopping from "./Stopping";
import TourSchedule from "./TourSchedule";
import vehicleSeatLayoutList from "../layouts/service-bus/vehicle-seat-layout-list";

/*
id: String,
   routeNumber: String, //Eg: Colombo - Kandy 01
   title: String,
   stoppings: [String],
   vehicleType: String, // Luxury, Semi-Luxury, Normal,
   timetableType: String,
   distance: String,
   runningTime: String,
   timetableType: String,  //whether it is everyday, odd-even etc
   everyDayTimetable: Timetable,
   oddDayTimetable: Timetable,
   evenDayTimetable: Timetable,
   selectedDayTimetables: [Timetable],
   selectedDateTimetables: [Timetable],   // 2
   countryCode: String,

   journey: [Journey],
    returnJourney: [Journey],
    runningDays: [String],
    validUntil: Date


    const Journey = new Schema({ 
    start: String,
    end: String,
    transportServiceType: String,  //SLTB, PVT
    roadType: String,  // ExpressWay, Normal
    depot: String,
    ntcNumber: String,
    busRunningNumber: String,
    busRegistrationNumber: String,
    stoppings: [Stopping]
});

   */

const StoppingPlace = types.model({
  place: types.optional(types.string, ""),
  latitude: types.optional(types.number, 0.0),
  longitude: types.optional(types.number, 0.0),
})
.actions((self) => ({
  setPlace(place,latitude,longitude) {
    self.place = place;
    self.latitude = latitude;
    self.longitude = longitude;
  }
})
);






// A transport service and one of its vehicles, or any of them (vehicleId ""), that the tour would like to use
// for its schedules of one comfort class ("" for entries saved before there were classes).
export const PreferredVehicle = types.model({
  comfortClass: types.optional(types.string, ""),
  transportServiceId: types.optional(types.string, ""),
  transportServiceName: types.optional(types.string, ""),
  vehicleId: types.optional(types.string, ""),
  vehicleTitle: types.optional(types.string, ""),
  vehicleType: types.optional(types.string, ""),
  regNumber: types.optional(types.string, ""),
  // The vehicle's seat layout, as the tour's page reads it; "" when not known.
  vehicleSeatLayoutId: types.optional(types.string, ""),
  vehicleSeatLayoutTitle: types.optional(types.string, ""),
});
export type PreferredVehicleData = {
  comfortClass: string; transportServiceId: string; transportServiceName: string; vehicleId: string;
  vehicleTitle: string; vehicleType: string; regNumber: string;
  vehicleSeatLayoutId?: string; vehicleSeatLayoutTitle?: string;
};

const TourStore = types
  .model({
    id: types.optional(types.string, ""),
    objectId: types.optional(types.string, ""),
    vehicleType: types.optional(types.string, "Luxury Bus"),
    title: types.optional(types.string, ""),
    remarks: types.optional(types.string, ""),
    stoppingsPlaces: types.array(StoppingPlace),
    stoppings: types.array(Stopping),
    noOfSeats: types.optional(types.string, ""),
    noOfDays: types.optional(types.string, "1"),
    countryCode: types.optional(types.string, ""),
    photos: types.array(types.string),
    tags: types.array(types.string),
    schedules: types.array(TourSchedule),
    confirmationStartsBefore: types.optional(types.string, "7 Days"),
    confirmationFinishBefore: types.optional(types.string, "2 Days"),
    vehicleId: types.optional(types.string, ""),  
    driverMobileNumber: types.optional(types.string, ""),
    // In order of preference within each comfort class; only admins get it.
    preferredVehicles: types.array(PreferredVehicle),
    // Places to stay and eat, in order within each kind and comfort class; see app/preferred-places.ts. Admins only.
    preferredPlaces: types.optional(types.frozen<any[]>(), []),
  })
  .actions((self) => ({
    reset() {
      console.log("self::"+self);
      self.id = "";
      self.objectId = "";
      self.title = "";
      self.stoppingsPlaces=String[0];
      self.stoppings= String[0];
      self.schedules= TourSchedule[0];
      self.tags = String[0];
      self.photos = String[0];
      self.preferredVehicles.clear();
      self.preferredPlaces = [];
    },
    populate(tour) {
      self.id = tour.id;
      self.objectId = tour._id;
      self.title = tour.title;
      //self.photos = tour.photos;
      self.tags = tour.tags;
      self.noOfDays = tour.noOfDays;
      //self.stoppingsPlaces = tour.stoppingsPlaces;
      self.preferredVehicles.replace(Array.isArray(tour.preferredVehicles) ? tour.preferredVehicles.map((v) => ({
        comfortClass: String(v.comfortClass || ""),
        transportServiceId: String(v.transportServiceId || ""),
        transportServiceName: String(v.transportServiceName || ""),
        vehicleId: String(v.vehicleId || ""),
        vehicleTitle: String(v.vehicleTitle || ""),
        vehicleType: String(v.vehicleType || ""),
        regNumber: String(v.regNumber || ""),
        vehicleSeatLayoutId: String(v.vehicleSeatLayoutId || ""),
        vehicleSeatLayoutTitle: String(v.vehicleSeatLayoutTitle || ""),
      })) : []);
      self.preferredPlaces = Array.isArray(tour.preferredPlaces) ? tour.preferredPlaces : [];
    },
    setPreferredPlaces(list: any[]) {
      self.preferredPlaces = list.map((p) => ({ ...p }));
    },
    setPreferredVehicles(list: PreferredVehicleData[]) {
      self.preferredVehicles.replace(list.map((v) => ({ ...v })));
    },
    setId(id) {
      self.id = id;
    },
    setObjectId(objectId) {
      self.objectId = objectId;
    },
    setVehicleType(vehicleType) {
      self.vehicleType = vehicleType;
    },
    setNoOfSeats(noOfSeats) {
      self.noOfSeats = noOfSeats;
    },
    setNoOfDays(noOfDays) {
      self.noOfDays = noOfDays;
    },
    setTitle(title) {
      self.title = title;
    },
    setTags(tags) {
      self.tags = tags;
    },
    addPhoto(photo){
      self.photos.push(photo);
      console.log("No of photo:"+self.photos.length);
    },  
    addPhotoAfterIndex(photo,index){
      self.photos.splice(index, 0, photo);
      console.log("No of photo:"+self.photos.length);
    },  
    getPhoto(index){
      console.log("getPhotos No of photo:"+self.photos.length);
      console.log("GetPhotos index:"+index);
      return self.photos[index];
    },
    deletePhoto(index){
      console.log("No of photo before deletion:"+self.photos.length);
      console.log("GetPhotos index:"+index);
      self.photos.remove(self.photos[index]);
      console.log("No of photo after deletion:"+self.photos.length);
    },
    addStopping(title,place,latitude,longitude,day,time,waitingTime){
      self.stoppings.push({
        title,
        place,
        latitude,
        longitude,
        day,
        time,
        waitingTime
      })
    },
    updateStopping(oldLatitude, oldLongitude,title,place,latitude, longitude,time, day, waitingTime){
      const oldStopping = self.stoppings.find(s => s.latitude === oldLatitude && s.longitude === oldLongitude);
      oldStopping.latitude = latitude;
      oldStopping.longitude = longitude;
      oldStopping.place = place;
      oldStopping.title = title;
      oldStopping.time = time;
      oldStopping.waitingTime = waitingTime;
      oldStopping.day = day;
    },
    deleteStopping(stopping){
      self.stoppings.remove(stopping);
    },
    deleteStoppingById(latitude, longitude){
      const stopping = self.stoppings.find(s => s.latitude === latitude && s.longitude === longitude);
      console.log("####"+stopping.latitude+","+stopping.longitude);
      self.stoppings.remove(stopping);
    },
    
    addStoppingAtIndex(title,place,latitude,longitude,day,time,waitingTime,index){
      self.stoppings.splice(index, 0, {title,place,latitude,longitude,day,time,waitingTime});
    },
    addStoppingPlace(place,latitude,longitude){
      self.stoppingsPlaces.push({
        place,latitude,longitude
      })
    },
    addStoppingPlaceAtIndex(place,latitude,longitude,index){
      self.stoppingsPlaces.splice(index, 0, {place,latitude,longitude});
    },
     deleteStoppingPlaceByPlace(place){
       const stoppingPlace = self.stoppingsPlaces.find(p => p.place === place);
       self.stoppingsPlaces.remove(stoppingPlace);
    },
    deleteStoppingPlace(index){
      //const s = self.stoppings.find(s => s === stopping);
      self.stoppingsPlaces.remove(self.stoppingsPlaces[index]);
    },
    getIndex(stopping){
      return self.stoppings.findIndex(q => q === stopping);
    },
    getStoppingsPlacesIndex(stoppingPlace){
      return self.stoppingsPlaces.findIndex(q => q === stoppingPlace);
    },
    getStopping(index){
      return self.stoppings[index];
    },
   

    addSchedule(id,remarks,startDate,startTime,confirmationStartTime,confirmationEndTime,vehicleId,bookings){
      console.log("Adding schedule"+startDate);
      self.schedules.push({
        id,
        remarks,
        startDate,
        startTime,
        confirmationStartTime,
        confirmationEndTime,
        vehicleId,
        bookings
      })
    },
    addScheduleAtIndex(title,place,latitude,longitude,day,time,waitingTime,index){
      self.stoppings.splice(index, 0, {title,place,latitude,longitude,day,time,waitingTime});
    },
    getSchedule(index){
      return self.schedules[index];
    },
    deleteSchedule(index){
      self.schedules.remove(self.schedules[index]);
    },
  }))
  .views((self) => ({
    getStoppings() {
      return self.stoppings.length;
    }
  })
);

export default TourStore;
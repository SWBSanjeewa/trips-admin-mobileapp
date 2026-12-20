import React, { memo, useCallback, useState, useEffect,useRef } from 'react'
import { IndexPath } from "@ui-kitten/components";
import { Text, View, StyleSheet } from 'react-native'
import { Image } from 'expo-image'
import { MaterialIcons } from '@expo/vector-icons'
import type { AutocompleteDropdownItem, IAutocompleteDropdownProps } from 'react-native-autocomplete-dropdown'
import { AutocompleteDropdown } from 'react-native-autocomplete-dropdown'
import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';
import AppStore from "../../../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { getSeatLayoutCapacity } from "../../../../app/seat-layout-capacity";
import { BASE_URL } from "../../../../config";

type LayoutSuggestionsProps = Omit<IAutocompleteDropdownProps, 'ref' | 'dataSet'> & {
  onSeatCapacityChange?: (capacity: number) => void;
  initialLayout?: any;
  // When given, the selection is reported here instead of being written to the tour schedule,
  // so other screens (e.g. Add Bus) can reuse this picker. id is "" when cleared.
  onLayoutChange?: (id: string, layout: any | null) => void;
  // The id already chosen by the caller; used with onLayoutChange.
  selectedLayoutId?: string;
};

export const VehicleLayoutSuggestions = memo(({ onSeatCapacityChange, initialLayout, onLayoutChange, selectedLayoutId, ...props }: LayoutSuggestionsProps) => {
  const [loading, setLoading] = useState(false)
  const [remoteDataSet, setRemoteDataSet] = useState<AutocompleteDropdownItem[] | null>(null)
  // In edit mode the schedule's current layout is shown as selected.
  const [selectedItem, setSelectedItem] = useState<AutocompleteDropdownItem | null>(initialLayout || null)
  const appStore = useStore(AppStore);
  const [vehicleLayoutSuggestionsList, setVehicleLayoutSuggestionsList] = useState<any[]>([])
  const dropdownControllerRef = useRef(null);
  // Layout ids whose photo has loaded; the rest show a bus icon.
  const [loadedPhotoIds, setLoadedPhotoIds] = useState<Record<string, boolean>>({});

  const client = axios.create({
	  baseURL: BASE_URL
  });

  // The title list may only carry id/title; fall back to the title search, which returns the full layout.
  const loadFullLayout = async(value) => {
    if(value.noOfRows != null) return value;
    try {
      const config: AxiosRequestConfig = {
        headers: { 'Accept': 'application/json', 'token': appStore.user.accessToken } as RawAxiosRequestHeaders,
      };
      const response: AxiosResponse = await client.get(`/vehicleSeatLayouts/title/search/`+encodeURIComponent(value.title), config);
      return (response.data || []).find((layout) => layout.id === value.id) || value;
    } catch(err) {
      console.log(err);
      return value;
    }
  };

  const onVehicleLayoutSelect = async(value) =>{
    setSelectedItem(value || null);
    if(value){
      console.log("VehicleSeatLayoutId::"+value.id);
      // The dropdown also reports the prefilled layout when it opens in edit mode.
      // Same layout as the schedule already has: keep its saved seat limits.
      if(onLayoutChange){
        if(value.id === selectedLayoutId) return;
        const layout = await loadFullLayout(value);
        onLayoutChange(value.id, layout);
        onSeatCapacityChange && onSeatCapacityChange(getSeatLayoutCapacity(layout));
        return;
      }
      if(value.id === appStore.tourSchedule.vehicleSeatLayoutId) return;
      appStore.tourSchedule.setVehicleSeatLayoutId(value.id);
      const layout = await loadFullLayout(value);
      onSeatCapacityChange && onSeatCapacityChange(getSeatLayoutCapacity(layout));
     // appStore.tour.setVehicleSeatLayoutId(value.id);
    }
	}

  const onClearPress = useCallback(() => {
     setSelectedItem(null);
     if(onLayoutChange){
       onLayoutChange("", null);
     }else{
       appStore.tour.setVehicleSeatLayoutId("");
       appStore.tourSchedule.setVehicleSeatLayoutId("");
     }
     onSeatCapacityChange && onSeatCapacityChange(0);
   }, [onSeatCapacityChange, onLayoutChange])

  
  // Skip records without an id or title; they render as blank rows.
  const validLayouts = (items: any): any[] =>
    Array.isArray(items) ? items.filter((item) => item && item.id && String(item.title || "").trim() !== "") : [];

  const loadSeatLayouts = async() => {
    console.log("loadSeatLayouts ...");
    const config: AxiosRequestConfig = {
      headers: {
        'Accept': 'application/json',
        'token': appStore.user.accessToken
      } as RawAxiosRequestHeaders,
      };
      try {	
      console.log(`/vehicleSeatLayouts/title/list`);
      const response: AxiosResponse = await client.get(`/vehicleSeatLayouts/title/list` , config);
      setLoading(false);
      console.log(response.status);
      console.log(response.data);
      if(response.data !=null && response.data.length > 0 ) {
        setVehicleLayoutSuggestionsList(validLayouts(response.data));
       // appStore.tour.setVehicleSeatLayoutId();
       // console.log("Name::"+response.data[0].name);
        //console.log("Id::"+response.data[0]._id);
       //appStore.tour.setTransportServiceId(response.data[0]._id);
       // appStore.tour.setTransportServiceName(response.data[0].name);
       // appStore.tour.setTransportServiceThemeColor(response.data[0].themeColor);
      }else{
        setVehicleLayoutSuggestionsList([]);
      }
      } catch(err) {
      console.log(err);
      setLoading(false);
      }  
    
  };

  useEffect(() => {
        const fetch = async ()=>{
          
          appStore.vehicleSeatLayouts.reset();
          await loadSeatLayouts();
          setLoading(false);
        }
    
        fetch();	
    
      }, []);


  const getVehicleLayoutSuggestions = useCallback(async q => {
    const filterToken = q.toLowerCase()
    appStore.vehicleSeatLayouts.reset();
    if (typeof q !== 'string' || q.length == 0) {
      //setVehicleLayoutSuggestionsList(null);
      appStore.vehicleSeatLayouts.reset();
      loadSeatLayouts()
      return
    }

    if (typeof q !== 'string' || q.length < 3) {
      
      //setVehicleLayoutSuggestionsList(null)
      return
    }
    setLoading(true)
    
    const config: AxiosRequestConfig = {
        headers: {
          'Accept': 'application/json',
          'token': appStore.user.accessToken
        } as RawAxiosRequestHeaders,
      };
      try {	
        const response: AxiosResponse = await client.get(`/vehicleSeatLayouts/title/search/`+q , config);
        setLoading(false);
       
        console.log("##"+response.data);  
        const items = await response.data;
      
        console.log("## suggestions:"+items);  
        console.log(items);  
        setVehicleLayoutSuggestionsList(validLayouts(items))
        
        setLoading(false) 
      } catch(err) {
        console.log(err);
        setLoading(false);
      }  
    
    
  }, [])

  const renderLayoutItem = (item: any) => {
    const capacity = getSeatLayoutCapacity(item);
    const left = Number(item.noOfColumnsLeft) || 0;
    const right = Number(item.noOfColumnsRight) || 0;
    const rows = Number(item.noOfRows) || 0;
    const isSelected = selectedItem?.id === item.id;
    return (
      <View style={[styles.item, isSelected && styles.itemSelected]}>
        <View style={[styles.thumb, !loadedPhotoIds[item.id] && styles.thumbPlaceholder]}>
          {!loadedPhotoIds[item.id] && (
            <MaterialIcons name="directions-bus" size={26} color="#818CF8" />
          )}
          <Image
            source={BASE_URL + "/vehicleSeatLayouts/"+item.id+"/photos"}
            contentFit="contain"
            contentPosition="center"
            transition={150}
            style={[styles.thumbImage, !loadedPhotoIds[item.id] && styles.thumbImageHidden]}
            onLoad={() => setLoadedPhotoIds((prev) => prev[item.id] ? prev : { ...prev, [item.id]: true })}
          />
        </View>
        <View style={styles.itemBody}>
          <Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text>
          {capacity > 0 && (
            <View style={styles.metaRow}>
              <View style={styles.metaPill}>
                <MaterialIcons name="event-seat" size={12} color="#4F46E5" />
                <Text style={styles.metaPillText}>{capacity} seats</Text>
              </View>
              <Text style={styles.metaText}>{left}+{right} · {rows} rows</Text>
            </View>
          )}
        </View>
        {isSelected
          ? <MaterialIcons name="check-circle" size={20} color="#4F46E5" />
          : <MaterialIcons name="chevron-right" size={20} color="#D1D5DB" />}
      </View>
    );
  };

  return (
    <>
      <AutocompleteDropdown
        dataSet={vehicleLayoutSuggestionsList}
        closeOnBlur={false}
        useFilter={false}
        initialValue={initialLayout ? { id: initialLayout.id, title: initialLayout.title } : undefined}
        onClear={onClearPress}
        clearOnFocus={false}
        inputHeight={44}
        inputContainerStyle={styles.inputContainer}
        LeftComponent={
          <View style={styles.leftIcon}>
            <MaterialIcons name="search" size={20} color="#9CA3AF" />
          </View>
        }
        textInputProps={{
          placeholder: 'Search seat layouts',
          placeholderTextColor: '#9CA3AF',
          autoCorrect: false,
          autoCapitalize: 'none',
          style: styles.textInput,
        }}
        rightButtonsContainerStyle={styles.rightButtons}
        ChevronIconComponent={<MaterialIcons name="keyboard-arrow-down" size={22} color="#6B7280" />}
        ClearIconComponent={<MaterialIcons name="cancel" size={18} color="#9CA3AF" />}
        suggestionsListMaxHeight={300}
        suggestionsListContainerStyle={styles.suggestionsList}
        renderItem={renderLayoutItem}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        EmptyResultComponent={
          <View style={styles.empty}>
            <MaterialIcons name="search-off" size={22} color="#9CA3AF" />
            <Text style={styles.emptyText}>No seat layouts found</Text>
            <Text style={styles.emptyHint}>Type at least 3 letters to search</Text>
          </View>
        }
        onSelectItem={onVehicleLayoutSelect}
        loading={loading}
        onChangeText={getVehicleLayoutSuggestions}
        {...props}
      />
     
    </>
  )
})

const styles = StyleSheet.create({
  inputContainer: {
    backgroundColor: '#F7F9FC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E4E9F2',
  },
  leftIcon: {
    justifyContent: 'center',
    paddingLeft: 12,
  },
  textInput: {
    fontSize: 14,
    color: '#111827',
    paddingLeft: 8,
  },
  rightButtons: {
    right: 6,
    height: 44,
    alignSelf: 'center',
  },
  suggestionsList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EEF0F5',
    marginTop: 6,
    paddingVertical: 4,
    shadowColor: '#1E1B4B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  itemSelected: {
    backgroundColor: '#EEF2FF',
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  thumbPlaceholder: {
    backgroundColor: '#EEF2FF',
    borderColor: '#E0E7FF',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
    borderRadius: 6,
  },
  thumbImageHidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  itemBody: {
    flex: 1,
    marginRight: 8,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginRight: 8,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
    marginLeft: 3,
  },
  metaText: {
    fontSize: 12,
    color: '#6B7280',
  },
  separator: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginLeft: 80,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 18,
  },
  emptyText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginTop: 6,
  },
  emptyHint: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 2,
  },
});

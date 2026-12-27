import { asyncThunkCreator, buildCreateSlice, current, PayloadAction } from '@reduxjs/toolkit';

import { AppDispatch, RootState } from '@/store/store';

import Converter from '@/lib/conversion/Converter';
import { zipAndSave } from '@/lib/utils/zipAndSave';
import {
  getActiveOutputTarget,
  getInputSettings,
} from '@/store/slices/conversionSettingsSlice/conversionSettingsSlice';
import type { ProcessedFile } from '@/types/files';

const createProcessFilesSlice = buildCreateSlice({
  creators: { asyncThunk: asyncThunkCreator },
});

interface ProcessFilesState {
  loading: boolean;
  files: ProcessedFile[];
  // Source files that failed in the last run
  failedSourceIds: string[];
}

const initialState: ProcessFilesState = {
  loading: false,
  files: [],
  failedSourceIds: [],
};

const processFilesSlice = createProcessFilesSlice({
  name: 'processFiles',
  initialState,

  reducers: (create) => ({
    convertFiles: create.asyncThunk<void, void>(
      async (_: void, thunkApi) => {
        const state = thunkApi.getState() as RootState;
        const dispatch = thunkApi.dispatch as AppDispatch;

        const converter = new Converter(
          getActiveOutputTarget(state),
          getInputSettings(state),
          dispatch,
        );

        try {
          await converter.convert(state.sourceFiles);
        } catch (err) {
          console.error(err);
        }

        converter.dispose();
      },
      {
        pending: (state) => {
          state.loading = true;
          state.failedSourceIds = [];
        },
        fulfilled: (state) => {
          state.loading = false;
        },
      },
    ),

    addConvertedFile: create.reducer((state, action: PayloadAction<ProcessedFile>) => {
      const isSameFileInState = current(state).files.some(
        (file) => file.name === action.payload.name,
      );

      let name = action.payload.name;

      if (isSameFileInState) {
        name = `${name}_${Date.now()}`;
      }

      state.files.push({ ...action.payload, name });
    }),

    markSourceFailed: create.reducer((state, action: PayloadAction<string>) => {
      state.failedSourceIds.push(action.payload);
    }),

    removeConvertedFile: create.reducer((state, action: PayloadAction<string>) => {
      const fileToRemove = current(state).files.find((el) => el.id === action.payload);

      if (fileToRemove) {
        URL.revokeObjectURL(fileToRemove.blobURL);
      }

      return {
        ...state,
        files: state.files.filter((el) => el.id !== action.payload),
      };
    }),

    removeAllConvertedFiles: create.reducer((state) => {
      current(state).files.forEach((file) => {
        URL.revokeObjectURL(file.blobURL);
      });

      return {
        ...state,
        files: [],
      };
    }),

    downloadAllFiles: create.asyncThunk<void, void>(
      async (_: void, thunkApi) => {
        const state = thunkApi.getState() as RootState;
        const {
          processFiles: { files },
          conversionSettings: { activeFormat },
        } = state;

        try {
          await zipAndSave(files, activeFormat);
        } catch (err) {
          console.error(`Error generating zip archive:`, (err as Error).message);
        }
      },
      {
        pending: (state) => {
          state.loading = true;
        },
        fulfilled: (state) => {
          state.loading = false;
        },
      },
    ),
  }),
});

export const {
  addConvertedFile,
  markSourceFailed,
  removeConvertedFile,
  removeAllConvertedFiles,
  convertFiles,
  downloadAllFiles,
} = processFilesSlice.actions;

export const getAllProcessedFiles = (state: RootState) => state.processFiles.files;
export const getFailedSourceIds = (state: RootState) => state.processFiles.failedSourceIds;
export const isProcessingLoading = (state: RootState) => state.processFiles.loading;

export default processFilesSlice.reducer;

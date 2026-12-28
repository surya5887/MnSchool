import axios from 'axios';

const getCloudinaryConfig = () => {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'unsigned_preset';
  if (!cloudName || String(cloudName).trim() === '' || String(cloudName) === 'undefined') {
    throw new Error('Image/Document upload service (Cloudinary) is not configured in environment variables.');
  }
  return { cloudName: String(cloudName).trim(), uploadPreset: String(uploadPreset).trim() };
};

export const uploadImageToCloudinary = async (file: File): Promise<string> => {
  const { cloudName, uploadPreset } = getCloudinaryConfig();
  const url = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);

  try {
    const response = await axios.post(url, formData);
    return response.data.secure_url;
  } catch (error: any) {
    console.error("Error uploading image to Cloudinary", error);
    const msg = error?.response?.data?.error?.message || error?.message || 'Image upload failed';
    throw new Error(msg);
  }
};

export const uploadFileToCloudinary = async (file: File): Promise<string> => {
  const { cloudName, uploadPreset } = getCloudinaryConfig();
  const url = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);

  try {
    const response = await axios.post(url, formData);
    return response.data.secure_url;
  } catch (error: any) {
    console.error("Error uploading file to Cloudinary", error);
    const msg = error?.response?.data?.error?.message || error?.message || 'File upload failed';
    throw new Error(msg);
  }
};

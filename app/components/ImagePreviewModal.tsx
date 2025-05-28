import React from 'react'
import { Modal, View, TouchableOpacity, Image, Text, StyleSheet } from 'react-native'
import { X, Trash2, RotateCcw, RotateCw, Crop, ArrowLeft } from 'lucide-react-native'

export default function ImagePreviewModal({
  visible,
  imageUri,
  onClose,
  onDelete,
  onRotate,
  onCrop,
  onPrev,
  onNext,
  index,
  total,
}: any) {
  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.previewModal}>
        <View style={styles.previewHeader}>
          <TouchableOpacity onPress={onClose} style={styles.previewCloseButton}>
            <X color="#fff" size={24} />
          </TouchableOpacity>
          <TouchableOpacity onPress={onDelete} style={styles.previewDeleteButton}>
            <Trash2 color="#fff" size={24} />
          </TouchableOpacity>
        </View>

        <View style={styles.rotationControls}>
          <TouchableOpacity style={styles.rotationControlButton} onPress={() => onRotate(-90)}>
            <RotateCcw size={24} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.rotationControlButton} onPress={() => onRotate(90)}>
            <RotateCw size={24} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.rotationControlButton} onPress={onCrop}>
            <Crop size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        {imageUri && (
          <View style={styles.previewContent}>
            <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="contain" />
            <Text style={styles.previewInfoText}>{index + 1} of {total}</Text>
          </View>
        )}

        {total > 1 && (
          <View style={styles.previewNav}>
            <TouchableOpacity style={styles.previewNavButton} onPress={onPrev}>
              <ArrowLeft color="#fff" size={30} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.previewNavButton} onPress={onNext}>
              <ArrowLeft color="#fff" size={30} style={{ transform: [{ rotate: '180deg' }] }} />
            </TouchableOpacity>
          </View>
        )}
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  previewModal: {
    flex: 1,
    backgroundColor: '#000000dd',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  previewHeader: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  previewCloseButton: {
    padding: 8,
    backgroundColor: '#1f2937',
    borderRadius: 24,
  },
  previewDeleteButton: {
    padding: 8,
    backgroundColor: '#ef4444',
    borderRadius: 24,
  },
  rotationControls: {
    position: 'absolute',
    top: 100,
    flexDirection: 'row',
    gap: 12,
  },
  rotationControlButton: {
    backgroundColor: '#374151',
    padding: 10,
    borderRadius: 50,
    marginHorizontal: 6,
  },
  previewContent: {
    width: '100%',
    height: '70%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewInfoText: {
    color: '#fff',
    marginTop: 10,
    fontSize: 14,
  },
  previewNav: {
    position: 'absolute',
    bottom: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '60%',
  },
  previewNavButton: {
    backgroundColor: '#4b5563',
    padding: 12,
    borderRadius: 50,
  },
})
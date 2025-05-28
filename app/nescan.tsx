import React, { useState, useEffect, useRef } from 'react'
import { View, SafeAreaView, StyleSheet, StatusBar, Alert } from 'react-native'
import { useCameraPermissions } from 'expo-camera'
import { useRouter } from 'expo-router'
import { useDispatch, useSelector } from 'react-redux'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as FileSystem from 'expo-file-system'
import * as Print from 'expo-print'
import * as ImageManipulator from 'expo-image-manipulator'

import CompanySelection from '@/app/components/CompanySelection'
import DocumentTypeSelection from '@/app/components/DocumentTypeSelection'
import TaxPeriodSelection from '@/app/components/TaxPeriodSelection'
import CameraScanner from '@/app/components/CameraScanner'
import ImagePreviewModal from '@/app/components/ImagePreviewModal'
import StepIndicator from '@/app/components/StepIndicator'

import { fetchCompanies, selectCompany, fetchActiveTaxPeriods } from '@/store/slices/bussiness'
import type { RootState, AppDispatch } from '@/store/store'

export default function ScanScreen() {
  const router = useRouter()
  const dispatch = useDispatch<AppDispatch>()
  const { companies, activeTaxPeriods, loading } = useSelector((state: RootState) => state.bussiness)

  const [step, setStep] = useState<'company' | 'document' | 'taxPeriod' | 'scan'>('company')
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null)
  const [transactionType, setTransactionType] = useState<'purchase' | 'sale' | 'other'>('purchase')
  const [documentSubtype, setDocumentSubtype] = useState<string | null>(null)
  const [selectedTaxPeriod, setSelectedTaxPeriod] = useState<number | null>(null)

  const [cameraPermission, requestPermission] = useCameraPermissions()
  const cameraRef = useRef<any>(null)

  const [scannedDocuments, setScannedDocuments] = useState<any[]>([])
  const [previewVisible, setPreviewVisible] = useState(false)
  const [previewIndex, setPreviewIndex] = useState(0)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    dispatch(fetchCompanies())
    resetForm()
  }, [])

  const resetForm = () => {
    setStep('company')
    setSelectedCompany(null)
    setTransactionType('purchase')
    setDocumentSubtype(null)
    setSelectedTaxPeriod(null)
    setScannedDocuments([])
    setPreviewIndex(0)
  }

  const handleNext = () => {
    if (step === 'company' && selectedCompany) {
      setStep('document')
    } else if (step === 'document') {
      if (transactionType === 'other') {
        setDocumentSubtype('Other Document')
        setStep('taxPeriod')
      } else if (documentSubtype) {
        setStep('scan')
      }
    } else if (step === 'taxPeriod' && selectedTaxPeriod) {
      setStep('scan')
    }
  }

  const takePicture = async () => {
    if (!cameraRef.current) return

    try {
      setIsProcessing(true)
      // Capture a lower resolution image for faster processing
      const result = await cameraRef.current.takePictureAsync({ quality: 0.5 })
      
      // Immediately add the scanned image for preview
      setScannedDocuments([...scannedDocuments, { imageUri: result.uri, rotation: 0 }])
      setPreviewIndex(scannedDocuments.length)
      setPreviewVisible(true)
    } catch (e) {
      console.error("Error taking picture:", e)
    } finally {
      setIsProcessing(false)
    }
  }

  const saveDocumentsToPDF = async () => {
    if (scannedDocuments.length === 0 || !documentSubtype || !selectedCompany) return

    setIsSaving(true)
    try {
      const timestamp = Date.now()
      const company = companies.find((c) => String(c.id) === selectedCompany)
      const companyName = company?.org_name?.replace(/\s+/g, '_') || 'Unknown'
      const companyId = company?.id
      const folderPath = `${FileSystem.documentDirectory}${companyName}_documents/`

      const folderInfo = await FileSystem.getInfoAsync(folderPath)
      if (!folderInfo.exists) {
        await FileSystem.makeDirectoryAsync(folderPath)
      }

      let imagesHtml = ''
      for (const doc of scannedDocuments) {
        const base64Image = await FileSystem.readAsStringAsync(doc.imageUri, {
          encoding: FileSystem.EncodingType.Base64,
        })
        imagesHtml += `
          <div class="page">
            <div class="image-container">
              <img src="data:image/jpeg;base64,${base64Image}" class="document-image" />
            </div>
          </div>
        `
      }

      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <title>Scanned Documents</title>
          <style>
            @page { size: A4 portrait; margin: 0; padding: 0; font-family: Arial; }
            body { margin: 0; padding: 0; font-family: Arial; }
            .page { page-break-after: always; height: 100vh; width: 100%; display: flex; justify-content: center; align-items: center; }
            .image-container { max-width: 100%; max-height: 100%; display: flex; justify-content: center; align-items: center; }
            .document-image { max-width: 100%; max-height: 98vh; object-fit: contain; }
          </style>
        </head>
        <body>
          ${imagesHtml}
        </body>
        </html>
      `

      const { uri } = await Print.printToFileAsync({ html: htmlContent })
      const pdfFilename = `${transactionType}_${documentSubtype}_${timestamp}.pdf`
      const newUri = folderPath + pdfFilename
      await FileSystem.moveAsync({ from: uri, to: newUri })

      const metadata = {
        name: `${documentSubtype} Document`,
        documentType: transactionType,
        documentSubtype,
        companyId,
        companyName: company?.org_name,
        file_url: newUri,
      }

      await AsyncStorage.setItem(`document_metadata_${timestamp}`, JSON.stringify(metadata))

      resetForm()
      router.push("/") // Navigate back to documents screen
    } catch (error) {
      Alert.alert('Error', 'Failed to save PDF: ' + error.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleRotate = async (angle: number) => {
    const currentDoc = scannedDocuments[previewIndex]
    const updatedDocs = [...scannedDocuments]
    const newRotation = (currentDoc.rotation || 0) + angle

    // Immediately update the state for instant feedback
    updatedDocs[previewIndex] = { ...currentDoc, rotation: newRotation }
    setScannedDocuments(updatedDocs)

    // Process the actual rotation in the background
    const rotated = await ImageManipulator.manipulateAsync(
      currentDoc.imageUri,
      [{ rotate: angle }],
      { compress: 1, format: ImageManipulator.SaveFormat.PNG }
    )

    // Update the scannedDocuments with the new rotated URI
    updatedDocs[previewIndex] = { ...currentDoc, imageUri: rotated.uri }
    setScannedDocuments(updatedDocs)
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={step === 'scan' ? 'light-content' : 'dark-content'} />

      <StepIndicator currentStep={step === 'company' ? 1 : step === 'document' ? 2 : step === 'taxPeriod' ? 3 : 4} totalSteps={3} />

      {step === 'company' && (
        <CompanySelection
          companies={companies}
          selectedCompany={selectedCompany}
          onSelect={(id) => {
            setSelectedCompany(id)
            dispatch(selectCompany(id))
          }}
          onNext={handleNext}
          loading={loading}
        />
      )}

      {step === 'document' && (
        <DocumentTypeSelection
          transactionType={transactionType}
          setTransactionType={setTransactionType}
          documentSubtype={documentSubtype}
          onSubtypeSelect={setDocumentSubtype}
          onNext={handleNext}
        />
      )}

      {step === 'taxPeriod' && (
        <TaxPeriodSelection
          documentSubtype={documentSubtype}
          activeTaxPeriods={activeTaxPeriods}
          selectedTaxPeriod={selectedTaxPeriod}
          onSelect={setSelectedTaxPeriod}
          onNext={handleNext}
          loading={loading}
        />
      )}

      {step === 'scan' && cameraPermission?.granted && (
        <CameraScanner
          cameraRef={cameraRef}
          cameraType='back'
          setCameraType={() => {}}
          transactionType={transactionType}
          documentSubtype={documentSubtype}
          scannedDocuments={scannedDocuments}
          isProcessing={isProcessing}
          isSaving={isSaving}
          onTakePicture={takePicture}
          onSave={saveDocumentsToPDF}
        />
      )}

      <ImagePreviewModal
        visible={previewVisible}
        imageUri={scannedDocuments[previewIndex]?.imageUri}
        onClose={() => setPreviewVisible(false)}
        onDelete={() => {
          const newDocs = scannedDocuments.filter((_, i) => i !== previewIndex)
          setScannedDocuments(newDocs)
          setPreviewVisible(false)
          setPreviewIndex(0)
        }}
        onRotate={handleRotate}
        onPrev={() => setPreviewIndex(prev => (prev - 1 + scannedDocuments.length) % scannedDocuments.length)}
        onNext={() => setPreviewIndex(prev => (prev + 1) % scannedDocuments.length)}
        index={previewIndex}
        total={scannedDocuments.length}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
})
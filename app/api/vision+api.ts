export async function POST(request: Request) {
  try {
    const { image } = await request.json();
    
    const visionRequest = {
      requests: [
        {
          image: {
            content: image.split('base64,')[1]
          },
          features: [
            {
              type: 'TEXT_DETECTION'
            }
          ]
        }
      ]
    };

    const response = await fetch(
      `https://vision.googleapis.com/v1/images:annotate?key=AIzaSyC5W__hlPGI3Kq_zzZDsKwBF2Y_spcNdS8`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(visionRequest)
      }
    );

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error?.message || 'Failed to process image');
    }

    const text = data.responses[0]?.fullTextAnnotation?.text || '';
    return Response.json({ text });
  } catch (error) {
    console.error('Vision API Error:', error);
    return new Response('Failed to process image', { status: 500 });
  }
}